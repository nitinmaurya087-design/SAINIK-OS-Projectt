import asyncio
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import os
from pathlib import Path
from typing import Optional
import uuid

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.audit_service import append_audit_log, verify_audit_chain
from app.auth import get_current_user, require_commander
from app.config import settings
from app.database import SessionLocal, get_db
from app.gps_provider import get_active_gps_provider
from app.models import (
    Asset,
    AuditLog,
    Fault,
    FaultPhoto,
    InventoryItem,
    SyncChangeLog,
    User,
    VisibilityGrant,
)
from app.readiness import calculate_readiness

router = APIRouter(tags=["enterprise"])

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
MAX_PHOTO_BYTES = 5 * 1024 * 1024  # 5 MB


def _upload_dir() -> Path:
    p = Path(settings.UPLOAD_DIR)
    p.mkdir(parents=True, exist_ok=True)
    return p


class VisibilityGrantCreate(BaseModel):
    unit_name: str = Field(..., min_length=2, max_length=64)
    grant_type: str = Field(default="exercise", pattern="^(sos|exercise)$")
    reason: str = Field(..., min_length=3, max_length=256)
    duration_minutes: int = Field(default=60, ge=5, le=1440)


@router.get("/audit/logs")
def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    rows = (
        db.query(AuditLog)
        .order_by(AuditLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [
        {
            "id": r.id,
            "action": r.action,
            "entity_type": r.entity_type,
            "entity_id": r.entity_id,
            "actor_id": r.actor_id,
            "actor_name": r.actor_name,
            "details": json.loads(r.details_json),
            "prev_hash": r.prev_hash,
            "entry_hash": r.entry_hash,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.get("/audit/verify")
def verify_audit(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return verify_audit_chain(db)


@router.get("/readiness")
def get_readiness(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return calculate_readiness(db)


@router.post("/faults/{fault_id}/photos", status_code=status.HTTP_201_CREATED)
async def upload_fault_photo(
    fault_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    fault = db.query(Fault).filter(Fault.id == fault_id).first()
    if not fault:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fault not found")

    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Allowed: JPEG, PNG, WEBP",
        )

    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file")
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Photo exceeds 5 MB limit",
        )

    ext = ALLOWED_IMAGE_TYPES[file.content_type]
    safe_filename = f"{uuid.uuid4().hex}{ext}"
    dest = _upload_dir() / safe_filename
    dest.write_bytes(data)

    photo = FaultPhoto(
        fault_id=fault.id,
        filename=safe_filename,
        original_name=(file.filename or "photo")[:255],
        content_type=file.content_type,
        size_bytes=len(data),
        uploaded_by_id=current_user.id,
        uploaded_by_name=current_user.full_name,
        created_at=datetime.now(timezone.utc),
    )
    db.add(photo)
    append_audit_log(
        db,
        action="FAULT_PHOTO_UPLOADED",
        entity_type="fault",
        entity_id=fault.id,
        actor_id=current_user.id,
        actor_name=current_user.full_name,
        details={"filename": safe_filename, "size_bytes": len(data)},
    )
    db.commit()
    db.refresh(photo)
    return {
        "id": photo.id,
        "fault_id": photo.fault_id,
        "filename": photo.filename,
        "url": f"/uploads/{photo.filename}",
        "content_type": photo.content_type,
        "size_bytes": photo.size_bytes,
        "created_at": photo.created_at.isoformat(),
    }


@router.get("/faults/{fault_id}/photos")
def list_fault_photos(
    fault_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(FaultPhoto)
        .filter(FaultPhoto.fault_id == fault_id)
        .order_by(FaultPhoto.created_at.desc())
        .all()
    )
    return [
        {
            "id": p.id,
            "fault_id": p.fault_id,
            "filename": p.filename,
            "url": f"/uploads/{p.filename}",
            "original_name": p.original_name,
            "content_type": p.content_type,
            "size_bytes": p.size_bytes,
            "uploaded_by_name": p.uploaded_by_name,
            "created_at": p.created_at.isoformat(),
        }
        for p in rows
    ]


@router.get("/uploads/{filename}")
def get_uploaded_photo(
    filename: str,
    current_user: User = Depends(get_current_user),
):
    # Prevent path traversal strictly
    clean_name = os.path.basename(filename)
    if clean_name != filename or ".." in filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid filename")
    path = _upload_dir() / clean_name
    if not path.exists() or not path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found")
    return FileResponse(path)


@router.get("/assets/{asset_id}/qr-token")
def get_asset_qr_token(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")
    msg = f"{asset.id}:{asset.code}:{asset.unit_name}".encode("utf-8")
    sig = hmac.new(settings.SECRET_KEY.encode("utf-8"), msg, hashlib.sha256).hexdigest()[:16]
    return {
        "asset_id": asset.id,
        "code": asset.code,
        "name": asset.name,
        "unit_name": asset.unit_name,
        "sig": sig,
        "qr_payload": json.dumps(
            {"v": 1, "id": asset.id, "code": asset.code, "sig": sig},
            separators=(",", ":"),
        ),
    }


@router.get("/inventory/radar")
def get_spare_parts_radar(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    items = db.query(InventoryItem).filter(InventoryItem.is_spare_part.is_(True)).all()
    open_faults = db.query(Fault).filter(Fault.status != "resolved").all()
    assets_by_id = {a.id: a for a in db.query(Asset).all()}

    faults_by_type: dict[str, int] = {}
    for f in open_faults:
        a = assets_by_id.get(f.asset_id)
        atype = a.asset_type if a else "Unknown"
        faults_by_type[atype] = faults_by_type.get(atype, 0) + 1

    categories: dict[str, dict[str, int]] = {}
    shortages = []
    for item in items:
        cat = categories.setdefault(
            item.category, {"total": 0, "available": 0, "minimum": 0, "low_or_out": 0}
        )
        cat["total"] += 1
        cat["available"] += item.quantity_available
        cat["minimum"] += item.minimum_stock_level
        if item.quantity_available <= item.minimum_stock_level:
            cat["low_or_out"] += 1
            shortages.append(
                {
                    "id": item.id,
                    "item_code": item.item_code,
                    "name": item.name,
                    "category": item.category,
                    "quantity_available": item.quantity_available,
                    "minimum_stock_level": item.minimum_stock_level,
                    "suggested_replenish": max(
                        item.minimum_stock_level * 2 - item.quantity_available, 1
                    ),
                    "severity": "critical" if item.quantity_available == 0 else "warning",
                    "compatible_asset_types": item.compatible_asset_types,
                }
            )

    radar_series = [
        {
            "category": cat,
            "health_pct": (
                round(min(100.0, (stats["available"] / max(stats["minimum"], 1)) * 100), 1)
            ),
            "available": stats["available"],
            "minimum": stats["minimum"],
            "low_or_out": stats["low_or_out"],
        }
        for cat, stats in categories.items()
    ]

    return {
        "total_spare_parts": len(items),
        "shortage_count": len(shortages),
        "open_faults_by_asset_type": faults_by_type,
        "radar_series": radar_series,
        "shortages": sorted(shortages, key=lambda x: x["quantity_available"]),
    }


@router.get("/privacy/grants")
def list_visibility_grants(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    rows = db.query(VisibilityGrant).order_by(VisibilityGrant.created_at.desc()).all()
    out = []
    for g in rows:
        exp = g.expires_at if g.expires_at.tzinfo else g.expires_at.replace(tzinfo=timezone.utc)
        out.append(
            {
                "id": g.id,
                "unit_name": g.unit_name,
                "grant_type": g.grant_type,
                "reason": g.reason,
                "granted_by_name": g.granted_by_name,
                "expires_at": exp.isoformat(),
                "is_active": bool(g.is_active and exp > now),
                "created_at": g.created_at.isoformat(),
            }
        )
    return out


@router.post("/privacy/grants", status_code=status.HTTP_201_CREATED)
def create_visibility_grant(
    payload: VisibilityGrantCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=payload.duration_minutes)
    grant = VisibilityGrant(
        unit_name=payload.unit_name.strip(),
        grant_type=payload.grant_type,
        reason=payload.reason.strip(),
        granted_by_id=current_user.id,
        granted_by_name=current_user.full_name,
        expires_at=expires,
        is_active=True,
        created_at=now,
    )
    db.add(grant)
    db.flush()
    append_audit_log(
        db,
        action="VISIBILITY_GRANT_CREATED",
        entity_type="privacy_grant",
        entity_id=grant.id,
        actor_id=current_user.id,
        actor_name=current_user.full_name,
        details={
            "unit_name": grant.unit_name,
            "grant_type": grant.grant_type,
            "duration_minutes": payload.duration_minutes,
        },
    )
    db.commit()
    db.refresh(grant)
    return {
        "id": grant.id,
        "unit_name": grant.unit_name,
        "grant_type": grant.grant_type,
        "reason": grant.reason,
        "granted_by_name": grant.granted_by_name,
        "expires_at": grant.expires_at.isoformat(),
        "is_active": True,
        "created_at": grant.created_at.isoformat(),
    }


@router.post("/privacy/grants/{grant_id}/revoke")
def revoke_visibility_grant(
    grant_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    grant = db.query(VisibilityGrant).filter(VisibilityGrant.id == grant_id).first()
    if not grant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grant not found")
    grant.is_active = False
    append_audit_log(
        db,
        action="VISIBILITY_GRANT_REVOKED",
        entity_type="privacy_grant",
        entity_id=grant.id,
        actor_id=current_user.id,
        actor_name=current_user.full_name,
        details={"unit_name": grant.unit_name},
    )
    db.commit()
    return {"id": grant.id, "is_active": False}


@router.get("/telemetry/provider")
def get_telemetry_provider(current_user: User = Depends(get_current_user)):
    return get_active_gps_provider().get_status()


@router.get("/events/stream")
async def stream_events(current_user: User = Depends(get_current_user)):
    async def event_gen():
        last_seq = -1
        for _ in range(30):  # Bounded stream for safe resource cleanup
            db = SessionLocal()
            try:
                latest = db.query(SyncChangeLog).order_by(SyncChangeLog.seq.desc()).first()
                seq = latest.seq if latest else 0
            finally:
                db.close()
            if seq != last_seq:
                last_seq = seq
                yield f"data: {json.dumps({'seq': seq, 'ts': datetime.now(timezone.utc).isoformat()})}\n\n"
            else:
                yield ": heartbeat\n\n"
            await asyncio.sleep(3)

    return StreamingResponse(event_gen(), media_type="text/event-stream")
