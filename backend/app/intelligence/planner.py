import json
from typing import Any

from sqlalchemy.orm import Session

from app.audit_service import append_audit_log
from app.intelligence.predictive import predict_asset_risk
from app.models import Asset, InventoryItem, MaintenanceRecord, ResourcePlan, User


def create_resource_readiness_plan(
    db: Session,
    *,
    title: str,
    requirements: dict[str, int],
    duration_days: int,
    current_user: User,
) -> dict[str, Any]:
    """
    Non-tactical Resource Readiness Planner (Advisory Only).
    Evaluates authorized asset availability, predictive risk, maintenance status,
    and spare-parts stock. Does NOT perform tactical mission execution or routing.
    """
    assets = db.query(Asset).all()
    risk_by_asset = {a.id: predict_asset_risk(db, a) for a in assets}

    open_maint_asset_ids = {
        m.asset_id
        for m in db.query(MaintenanceRecord)
        .filter(MaintenanceRecord.status != "completed")
        .all()
    }
    inv_items = db.query(InventoryItem).all()
    out_of_stock_items = [i for i in inv_items if i.quantity_available == 0]
    low_stock_items = [
        i for i in inv_items if 0 < i.quantity_available <= i.minimum_stock_level
    ]

    selected_assets: list[dict[str, Any]] = []
    risky_assets: list[dict[str, Any]] = []
    recommended_actions: list[str] = []

    total_requested = 0
    total_fulfilled = 0

    for asset_type, needed in requirements.items():
        if needed <= 0:
            continue
        total_requested += needed
        candidates = [
            a
            for a in assets
            if a.asset_type == asset_type
            and a.status == "operational"
            and a.id not in open_maint_asset_ids
        ]
        # Prefer lowest predictive failure risk
        candidates.sort(key=lambda a: risk_by_asset[a.id]["risk_probability"])

        chosen = candidates[:needed]
        total_fulfilled += len(chosen)

        for a in chosen:
            r = risk_by_asset[a.id]
            entry = {
                "asset_id": a.id,
                "code": a.code,
                "name": a.name,
                "asset_type": a.asset_type,
                "unit_name": a.unit_name,
                "risk_probability": r["risk_probability"],
                "risk_level": r["risk_level"],
            }
            selected_assets.append(entry)
            if r["risk_level"] == "HIGH":
                risky_assets.append(entry)

        if len(chosen) < needed:
            recommended_actions.append(
                f"Shortfall of {needed - len(chosen)} {asset_type} unit(s): "
                "prioritize maintenance release or cross-unit reallocation."
            )

    if total_requested == 0:
        availability_ratio = 0.0
        recommended_actions.append("Specify at least 1 required asset to evaluate readiness.")
    else:
        availability_ratio = total_fulfilled / total_requested

    avg_risk = (
        sum(a["risk_probability"] for a in selected_assets) / len(selected_assets)
        if selected_assets
        else 0.5
    )
    parts_penalty = min(0.25, len(out_of_stock_items) * 0.08 + len(low_stock_items) * 0.03)
    duration_factor = min(0.1, max(0.0, (duration_days - 7) * 0.004))

    readiness_score = round(
        max(0.0, min(1.0, availability_ratio * (1.0 - avg_risk * 0.45) - parts_penalty - duration_factor)),
        3,
    )

    if readiness_score >= 0.8:
        verdict = "GO"
    elif readiness_score >= 0.6:
        verdict = "CAUTION"
    else:
        verdict = "NO-GO"

    if risky_assets:
        codes = ", ".join(a["code"] for a in risky_assets[:4])
        recommended_actions.append(
            f"Advisory: inspect elevated-risk selected assets ({codes}) before allocation."
        )
    if out_of_stock_items:
        names = ", ".join(i.item_code for i in out_of_stock_items[:3])
        recommended_actions.append(f"Replenish out-of-stock critical spares: {names}.")
    if not recommended_actions:
        recommended_actions.append(
            "All requested asset classes and spare-part reserves meet advisory thresholds."
        )

    result_payload = {
        "title": title,
        "duration_days": duration_days,
        "requirements": requirements,
        "readiness_score": readiness_score,
        "verdict": verdict,
        "total_requested": total_requested,
        "total_fulfilled": total_fulfilled,
        "selected_assets": selected_assets,
        "risky_assets": risky_assets,
        "parts_summary": {
            "out_of_stock_count": len(out_of_stock_items),
            "low_stock_count": len(low_stock_items),
        },
        "recommended_actions": recommended_actions,
        "is_advisory_only": True,
        "is_synthetic_demo": True,
    }

    row = ResourcePlan(
        title=title,
        duration_days=duration_days,
        requirements_json=json.dumps(requirements),
        readiness_score=readiness_score,
        verdict=verdict,
        result_json=json.dumps(result_payload),
        created_by_id=current_user.id,
        created_by_name=current_user.full_name,
    )
    db.add(row)
    db.flush()
    append_audit_log(
        db,
        action="RESOURCE_PLAN_CREATE",
        entity_type="resource_plan",
        entity_id=str(row.id),
        actor_id=current_user.id,
        actor_name=current_user.full_name,
        details={"title": title, "verdict": verdict, "readiness_score": readiness_score},
    )
    db.commit()
    db.refresh(row)

    return {"id": row.id, "created_at": row.created_at.isoformat(), **result_payload}
