from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.auth import get_allowed_units, get_current_user, require_commander
from app.database import get_db
from app.models import Asset, Fault, InventoryItem, MaintenanceRecord, StockMovement, User
from app.schemas import (
    InventoryItemCreate,
    InventoryItemOut,
    InventoryItemUpdate,
    MaintenanceCreate,
    MaintenanceOut,
    MaintenanceUpdate,
    PartActionRequest,
    StockAdjustRequest,
    StockMovementOut,
)
from app.sync_service import asset_to_dict, fault_to_dict, record_sync_change
from app.intelligence.predictive import invalidate_risk_cache

router = APIRouter(tags=["inventory-maintenance"])


def _movement_to_out(m: StockMovement) -> StockMovementOut:
    return StockMovementOut(
        id=m.id,
        item_id=m.item_id,
        item_code=m.item.item_code if m.item else f"ITEM-{m.item_id}",
        item_name=m.item.name if m.item else "Unknown Item",
        movement_type=m.movement_type,
        quantity_delta=m.quantity_delta,
        reference_type=m.reference_type,
        reference_id=m.reference_id,
        notes=m.notes,
        performed_by_id=m.performed_by_id,
        performed_by_name=m.performed_by_name,
        created_at=m.created_at,
    )


def _maintenance_to_out(rec: MaintenanceRecord) -> MaintenanceOut:
    return MaintenanceOut(
        id=rec.id,
        asset_id=rec.asset_id,
        asset_code=rec.asset.code if rec.asset else f"ID-{rec.asset_id}",
        asset_name=rec.asset.name if rec.asset else "Unknown Asset",
        fault_id=rec.fault_id,
        title=rec.title,
        notes=rec.notes,
        status=rec.status,
        authorized_by_id=rec.authorized_by_id,
        authorized_by_name=rec.authorized_by_name,
        created_at=rec.created_at,
        updated_at=rec.updated_at,
        completed_at=rec.completed_at,
    )


@router.get("/inventory", response_model=list[InventoryItemOut])
def list_inventory(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    stock_level: Optional[str] = Query(default=None),  # all | low | out | healthy
    spare_parts_only: bool = Query(default=False),
    unit_name: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(InventoryItem)
    allowed_units = get_allowed_units(db, current_user)
    if allowed_units is not None:
        query = query.filter(InventoryItem.unit_name.in_(allowed_units))
    if unit_name and unit_name != "all":
        query = query.filter(InventoryItem.unit_name == unit_name)
    if spare_parts_only:
        query = query.filter(InventoryItem.is_spare_part.is_(True))
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                InventoryItem.item_code.ilike(term),
                InventoryItem.name.ilike(term),
                InventoryItem.description.ilike(term),
            )
        )
    if category and category != "all":
        query = query.filter(InventoryItem.category == category)
    if stock_level == "out":
        query = query.filter(InventoryItem.quantity_available == 0)
    elif stock_level == "low":
        query = query.filter(
            InventoryItem.quantity_available > 0,
            InventoryItem.quantity_available <= InventoryItem.minimum_stock_level,
        )
    elif stock_level == "healthy":
        query = query.filter(
            InventoryItem.quantity_available > InventoryItem.minimum_stock_level
        )
    return query.order_by(InventoryItem.item_code.asc()).all()


@router.get("/inventory/movements", response_model=list[StockMovementOut])
def list_all_movements(
    item_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(StockMovement).options(joinedload(StockMovement.item))
    allowed_units = get_allowed_units(db, current_user)
    if allowed_units is not None:
        query = query.join(InventoryItem).filter(InventoryItem.unit_name.in_(allowed_units))
    if item_id is not None:
        query = query.filter(StockMovement.item_id == item_id)
    rows = query.order_by(StockMovement.created_at.desc()).limit(100).all()
    return [_movement_to_out(m) for m in rows]


@router.get("/inventory/{item_id}", response_model=InventoryItemOut)
def get_inventory_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inventory item not found")
    allowed_units = get_allowed_units(db, current_user)
    if allowed_units is not None and item.unit_name not in allowed_units:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Unit-scoped privacy restricts access to this inventory item",
        )
    return item


@router.post("/inventory", response_model=InventoryItemOut, status_code=status.HTTP_201_CREATED)
def create_inventory_item(
    payload: InventoryItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    existing = (
        db.query(InventoryItem)
        .filter(InventoryItem.item_code == payload.item_code.strip())
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Item code '{payload.item_code}' already exists",
        )
    now = datetime.now(timezone.utc)
    item = InventoryItem(**payload.model_dump(), created_at=now, updated_at=now)
    db.add(item)
    db.flush()
    if item.quantity_available > 0:
        db.add(
            StockMovement(
                item_id=item.id,
                movement_type="adjustment",
                quantity_delta=item.quantity_available,
                reference_type="initial",
                notes="Initial stock registration",
                performed_by_id=current_user.id,
                performed_by_name=current_user.full_name,
                created_at=now,
            )
        )
    db.commit()
    db.refresh(item)
    return item


@router.patch("/inventory/{item_id}", response_model=InventoryItemOut)
def update_inventory_item(
    item_id: int,
    payload: InventoryItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inventory item not found")
    updates = payload.model_dump(exclude_unset=True)
    if "item_code" in updates and updates["item_code"] != item.item_code:
        dup = db.query(InventoryItem).filter(InventoryItem.item_code == updates["item_code"]).first()
        if dup:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Item code already exists")
    for k, v in updates.items():
        setattr(item, k, v)
    item.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(item)
    return item


@router.post("/inventory/{item_id}/adjust", response_model=InventoryItemOut)
def adjust_inventory_stock(
    item_id: int,
    payload: StockAdjustRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inventory item not found")
    next_qty = item.quantity_available + payload.quantity_delta
    if next_qty < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Insufficient stock: cannot reduce below 0 (available={item.quantity_available})",
        )
    now = datetime.now(timezone.utc)
    item.quantity_available = next_qty
    item.updated_at = now
    db.add(
        StockMovement(
            item_id=item.id,
            movement_type="adjustment",
            quantity_delta=payload.quantity_delta,
            reference_type="manual",
            notes=payload.notes.strip() or "Commander stock adjustment",
            performed_by_id=current_user.id,
            performed_by_name=current_user.full_name,
            created_at=now,
        )
    )
    db.commit()
    db.refresh(item)
    return item


@router.post("/inventory/{item_id}/reserve", response_model=InventoryItemOut)
def reserve_spare_part(
    item_id: int,
    payload: PartActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inventory item not found")
    if item.quantity_available < payload.quantity:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Insufficient available stock ({item.quantity_available} available)",
        )
    now = datetime.now(timezone.utc)
    item.quantity_available -= payload.quantity
    item.reserved_quantity += payload.quantity
    item.updated_at = now
    db.add(
        StockMovement(
            item_id=item.id,
            movement_type="reserve",
            quantity_delta=-payload.quantity,
            reference_type="maintenance" if payload.maintenance_id else "manual",
            reference_id=payload.maintenance_id,
            notes=payload.notes.strip() or "Reserved for maintenance",
            performed_by_id=current_user.id,
            performed_by_name=current_user.full_name,
            created_at=now,
        )
    )
    db.commit()
    db.refresh(item)
    return item


@router.post("/inventory/{item_id}/issue", response_model=InventoryItemOut)
def issue_spare_part(
    item_id: int,
    payload: PartActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inventory item not found")

    now = datetime.now(timezone.utc)
    # Consume from reserved first, then from available
    from_reserved = min(item.reserved_quantity, payload.quantity)
    remaining = payload.quantity - from_reserved
    if item.quantity_available < remaining:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Insufficient stock to issue {payload.quantity} {item.unit}",
        )
    item.reserved_quantity -= from_reserved
    item.quantity_available -= remaining
    item.updated_at = now
    db.add(
        StockMovement(
            item_id=item.id,
            movement_type="issue",
            quantity_delta=-payload.quantity,
            reference_type="maintenance" if payload.maintenance_id else "manual",
            reference_id=payload.maintenance_id,
            notes=payload.notes.strip() or "Issued for asset maintenance",
            performed_by_id=current_user.id,
            performed_by_name=current_user.full_name,
            created_at=now,
        )
    )
    db.commit()
    db.refresh(item)
    return item


@router.post("/inventory/{item_id}/return", response_model=InventoryItemOut)
def return_spare_part(
    item_id: int,
    payload: PartActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inventory item not found")
    now = datetime.now(timezone.utc)
    item.quantity_available += payload.quantity
    item.updated_at = now
    db.add(
        StockMovement(
            item_id=item.id,
            movement_type="return",
            quantity_delta=payload.quantity,
            reference_type="maintenance" if payload.maintenance_id else "manual",
            reference_id=payload.maintenance_id,
            notes=payload.notes.strip() or "Returned unused part to depot",
            performed_by_id=current_user.id,
            performed_by_name=current_user.full_name,
            created_at=now,
        )
    )
    db.commit()
    db.refresh(item)
    return item


@router.get("/maintenance", response_model=list[MaintenanceOut])
def list_maintenance(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    asset_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(MaintenanceRecord).options(joinedload(MaintenanceRecord.asset))
    if status_filter and status_filter != "all":
        query = query.filter(MaintenanceRecord.status == status_filter)
    if asset_id is not None:
        query = query.filter(MaintenanceRecord.asset_id == asset_id)
    rows = query.order_by(MaintenanceRecord.created_at.desc()).all()
    return [_maintenance_to_out(r) for r in rows]


@router.post("/maintenance", response_model=MaintenanceOut, status_code=status.HTTP_201_CREATED)
def authorize_maintenance(
    payload: MaintenanceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    asset = db.query(Asset).filter(Asset.id == payload.asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")

    now = datetime.now(timezone.utc)
    if payload.fault_id is not None:
        fault = db.query(Fault).filter(Fault.id == payload.fault_id).first()
        if not fault:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Linked fault not found")
        if fault.status == "open":
            fault.status = "in_progress"
            fault.updated_at = now
            record_sync_change(db, "fault", fault.id, "UPDATE_FAULT", 1, fault_to_dict(fault), now)

    asset.status = "maintenance"
    asset.speed_kmh = 0.0
    asset.version += 1
    asset.last_updated = now
    record_sync_change(db, "asset", asset.id, "UPDATE_ASSET", asset.version, asset_to_dict(asset), now)

    rec = MaintenanceRecord(
        asset_id=asset.id,
        fault_id=payload.fault_id,
        title=payload.title.strip(),
        notes=payload.notes.strip(),
        status="authorized",
        authorized_by_id=current_user.id,
        authorized_by_name=current_user.full_name,
        created_at=now,
        updated_at=now,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    invalidate_risk_cache()
    loaded = (
        db.query(MaintenanceRecord)
        .options(joinedload(MaintenanceRecord.asset))
        .filter(MaintenanceRecord.id == rec.id)
        .first()
    )
    return _maintenance_to_out(loaded)


@router.patch("/maintenance/{record_id}", response_model=MaintenanceOut)
def update_maintenance(
    record_id: int,
    payload: MaintenanceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    rec = (
        db.query(MaintenanceRecord)
        .options(joinedload(MaintenanceRecord.asset))
        .filter(MaintenanceRecord.id == record_id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Maintenance record not found")

    now = datetime.now(timezone.utc)
    rec.status = payload.status
    if payload.notes is not None:
        rec.notes = payload.notes.strip()
    rec.updated_at = now

    if payload.status == "completed":
        rec.completed_at = now
        if rec.fault_id is not None:
            fault = db.query(Fault).filter(Fault.id == rec.fault_id).first()
            if fault and fault.status != "resolved":
                fault.status = "resolved"
                fault.updated_at = now
                record_sync_change(db, "fault", fault.id, "UPDATE_FAULT", 1, fault_to_dict(fault), now)

        if rec.asset:
            open_faults = (
                db.query(Fault)
                .filter(Fault.asset_id == rec.asset_id, Fault.status != "resolved")
                .count()
            )
            if open_faults == 0:
                rec.asset.status = "operational"
                rec.asset.version += 1
                rec.asset.last_updated = now
                record_sync_change(
                    db, "asset", rec.asset.id, "UPDATE_ASSET", rec.asset.version, asset_to_dict(rec.asset), now
                )

    db.commit()
    db.refresh(rec)
    invalidate_risk_cache()
    return _maintenance_to_out(rec)
