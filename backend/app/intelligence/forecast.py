import math
from typing import Any

from sqlalchemy.orm import Session, joinedload

from app.intelligence.predictive import predict_asset_risk
from app.models import Asset, AssetTypePart, InventoryItem


def ensure_asset_type_parts_seeded(db: Session) -> None:
    """Idempotently populate asset_type_parts from existing inventory items."""
    if db.query(AssetTypePart).count() > 0:
        return
    items = db.query(InventoryItem).all()
    if not items:
        return

    asset_types = [
        "Armored Carrier",
        "Recon Drone",
        "Logistics Truck",
        "Command Jeep",
        "Artillery Tractor",
        "Signal Relay",
    ]
    created = 0
    for item in items:
        compat = (item.compatible_asset_types or "").lower()
        matched = [at for at in asset_types if at.lower() in compat]
        if not matched:
            matched = [asset_types[item.id % len(asset_types)]]
        for at in matched:
            rate = 1.6 if item.is_spare_part else 1.2
            db.add(
                AssetTypePart(
                    asset_type=at,
                    inventory_item_id=item.id,
                    part_usage_rate=rate,
                )
            )
            created += 1
    if created:
        db.commit()


def compute_30day_forecast(db: Session) -> dict[str, Any]:
    """
    Compute 30-day spare-parts demand forecast:
      expected_demand = sum(asset_risk_probability * part_usage_rate)
    """
    ensure_asset_type_parts_seeded(db)

    assets = db.query(Asset).all()
    risk_by_type: dict[str, list[float]] = {}
    for a in assets:
        r = predict_asset_risk(db, a)
        risk_by_type.setdefault(a.asset_type, []).append(r["risk_probability"])

    mappings = (
        db.query(AssetTypePart)
        .options(joinedload(AssetTypePart.inventory_item))
        .all()
    )

    demand_by_item: dict[int, float] = {}
    item_by_id: dict[int, InventoryItem] = {}

    for m in mappings:
        if not m.inventory_item:
            continue
        item_by_id[m.inventory_item.id] = m.inventory_item
        risks = risk_by_type.get(m.asset_type, [])
        item_demand = sum(risk * m.part_usage_rate for risk in risks)
        demand_by_item[m.inventory_item.id] = (
            demand_by_item.get(m.inventory_item.id, 0.0) + item_demand
        )

    # Include unmapped inventory items with baseline 0 demand
    for item in db.query(InventoryItem).all():
        item_by_id.setdefault(item.id, item)
        demand_by_item.setdefault(item.id, 0.0)

    rows: list[dict[str, Any]] = []
    alerts: list[dict[str, Any]] = []

    for item_id, item in item_by_id.items():
        expected = round(demand_by_item.get(item_id, 0.0), 2)
        expected_ceil = int(math.ceil(expected))
        available = item.quantity_available
        shortfall = max(0, expected_ceil - available)
        reorder_qty = (
            shortfall + item.minimum_stock_level
            if shortfall > 0 or available <= item.minimum_stock_level
            else 0
        )

        if available == 0 or shortfall > 0:
            alert_level = "CRITICAL" if available == 0 or shortfall >= 3 else "LOW"
        elif available <= item.minimum_stock_level:
            alert_level = "LOW"
        else:
            alert_level = "OK"

        entry = {
            "inventory_item_id": item.id,
            "item_code": item.item_code,
            "name": item.name,
            "category": item.category,
            "compatible_asset_types": item.compatible_asset_types,
            "quantity_available": available,
            "minimum_stock_level": item.minimum_stock_level,
            "expected_30d_demand": expected,
            "shortfall": shortfall,
            "recommended_reorder_qty": reorder_qty,
            "alert_level": alert_level,
        }
        rows.append(entry)
        if alert_level in ("CRITICAL", "LOW"):
            alerts.append(entry)

    rows.sort(key=lambda r: (r["shortfall"], r["expected_30d_demand"]), reverse=True)
    return {
        "horizon_days": 30,
        "total_items": len(rows),
        "shortfall_items_count": sum(1 for r in rows if r["shortfall"] > 0),
        "alert_count": len(alerts),
        "alerts": alerts,
        "items": rows,
        "is_synthetic_demo": True,
    }
