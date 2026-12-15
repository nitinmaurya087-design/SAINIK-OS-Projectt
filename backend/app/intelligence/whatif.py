from typing import Any
from sqlalchemy.orm import Session

from app.models import Asset
from app.readiness import calculate_readiness


def simulate_what_if_readiness(
    db: Session, unavailable_asset_ids: list[int]
) -> dict[str, Any]:
    """
    Calculate before/after readiness assuming selected assets are unavailable.
    Strictly read-only: NEVER modifies database records.
    """
    before = calculate_readiness(db)
    unavailable_set = set(unavailable_asset_ids)

    assets = db.query(Asset).all()
    affected = [
        {"id": a.id, "code": a.code, "name": a.name, "current_status": a.status}
        for a in assets
        if a.id in unavailable_set
    ]

    total = len(assets)
    after_operational = sum(
        1 for a in assets if a.status == "operational" and a.id not in unavailable_set
    )
    after_fleet_pct = round((after_operational / total) * 100, 1) if total > 0 else 0.0

    bd = before["breakdown"]
    after_score = round(
        max(
            0.0,
            min(
                100.0,
                after_fleet_pct
                - bd["critical_fault_penalty"]
                - bd["spare_parts_penalty"]
                - bd["maintenance_backlog_penalty"],
            ),
        ),
        1,
    )
    if after_score >= bd["green_threshold"]:
        after_band = "GREEN"
    elif after_score >= bd["yellow_threshold"]:
        after_band = "YELLOW"
    else:
        after_band = "RED"

    return {
        "before": {
            "operational_assets": before["operational_assets"],
            "readiness_percentage": before["readiness_percentage"],
            "readiness_score": before["readiness_score"],
            "readiness_status": before["readiness_status"],
        },
        "after": {
            "operational_assets": after_operational,
            "readiness_percentage": after_fleet_pct,
            "readiness_score": after_score,
            "readiness_status": after_band,
        },
        "delta_score": round(after_score - before["readiness_score"], 1),
        "affected_assets": affected,
        "mutated_database": False,
        "is_synthetic_demo": True,
    }
