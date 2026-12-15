from typing import Any

from sqlalchemy.orm import Session

from app.config import settings
from app.models import Asset, Fault, InventoryItem, MaintenanceRecord


def calculate_readiness(db: Session) -> dict[str, Any]:
    """
    Centralized 0–100 demo readiness calculation.
    Formula (fictional demonstration metric only):
      fleet_score = (operational_assets / total_assets) * 100
      critical_fault_penalty = min(open_critical_faults * 4, 20)
      low_stock_penalty = min((low_stock_parts * 2) + (out_of_stock_parts * 4), 16)
      backlog_penalty = min(maintenance_backlog * 2, 10)
      readiness_score = clamp(fleet_score - penalties, 0, 100)
    """
    assets = db.query(Asset).all()
    total = len(assets)
    operational = sum(1 for a in assets if a.status == "operational")
    faulty = sum(1 for a in assets if a.status == "faulty")
    maintenance = sum(1 for a in assets if a.status == "maintenance")

    open_faults = db.query(Fault).filter(Fault.status != "resolved").count()
    open_critical_faults = (
        db.query(Fault)
        .filter(Fault.status != "resolved", Fault.severity == "critical")
        .count()
    )
    low_stock_parts = (
        db.query(InventoryItem)
        .filter(
            InventoryItem.quantity_available > 0,
            InventoryItem.quantity_available <= InventoryItem.minimum_stock_level,
        )
        .count()
    )
    out_of_stock_parts = (
        db.query(InventoryItem)
        .filter(InventoryItem.quantity_available == 0)
        .count()
    )
    maintenance_backlog = (
        db.query(MaintenanceRecord)
        .filter(MaintenanceRecord.status != "completed")
        .count()
    )

    fleet_pct = round((operational / total) * 100, 1) if total > 0 else 0.0
    crit_penalty = min(open_critical_faults * 4, 20)
    stock_penalty = min((low_stock_parts * 2) + (out_of_stock_parts * 4), 16)
    backlog_penalty = min(maintenance_backlog * 2, 10)
    readiness_score = round(max(0.0, min(100.0, fleet_pct - crit_penalty - stock_penalty - backlog_penalty)), 1)

    if readiness_score >= settings.READINESS_GREEN_THRESHOLD:
        status_band = "GREEN"
    elif readiness_score >= settings.READINESS_YELLOW_THRESHOLD:
        status_band = "YELLOW"
    else:
        status_band = "RED"

    return {
        "total_assets": total,
        "operational_assets": operational,
        "faulty_assets": faulty,
        "maintenance_assets": maintenance,
        "open_faults": open_faults,
        "open_critical_faults": open_critical_faults,
        "low_stock_parts": low_stock_parts,
        "out_of_stock_parts": out_of_stock_parts,
        "maintenance_backlog": maintenance_backlog,
        "readiness_percentage": fleet_pct,
        "readiness_score": readiness_score,
        "readiness_status": status_band,
        "readiness_formula": "clamp((operational/total)*100 - crit_penalty - stock_penalty - backlog_penalty, 0, 100) [Demo Metric]",
        "breakdown": {
            "fleet_pct": fleet_pct,
            "critical_fault_penalty": crit_penalty,
            "spare_parts_penalty": stock_penalty,
            "maintenance_backlog_penalty": backlog_penalty,
            "green_threshold": settings.READINESS_GREEN_THRESHOLD,
            "yellow_threshold": settings.READINESS_YELLOW_THRESHOLD,
        },
    }
