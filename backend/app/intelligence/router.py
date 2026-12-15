import asyncio
from datetime import datetime, timezone
import json
from typing import Dict

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_commander
from app.config import settings
from app.database import SessionLocal, get_db
from app.intelligence.forecast import compute_30day_forecast
from app.intelligence.planner import create_resource_readiness_plan
from app.intelligence.predictive import list_top_risky_assets, predict_asset_risk
from app.models import Asset, ResourcePlan, User, VisibilityGrant

router = APIRouter(tags=["intelligence"])


class ResourcePlanRequest(BaseModel):
    title: str = Field(default="Advisory Readiness Check", min_length=3, max_length=128)
    requirements: Dict[str, int] = Field(..., min_length=1)
    duration_days: int = Field(default=7, ge=1, le=90)


def _allowed_units(db: Session, user: User) -> set[str] | None:
    if user.role == "commander" or not settings.PRIVACY_STRICT_UNIT_SCOPE:
        return None
    now = datetime.now(timezone.utc)
    allowed = {user.unit_name}
    grants = db.query(VisibilityGrant).filter(VisibilityGrant.is_active.is_(True)).all()
    for g in grants:
        exp = g.expires_at if g.expires_at.tzinfo else g.expires_at.replace(tzinfo=timezone.utc)
        if exp > now:
            allowed.add(g.unit_name)
    return allowed


@router.get("/assets/risk/top")
def get_top_risky_assets(
    limit: int = Query(default=5, ge=1, le=20),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return list_top_risky_assets(db, limit=limit, allowed_units=_allowed_units(db, current_user))


@router.get("/assets/{asset_id}/risk")
def get_asset_risk(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")
    allowed = _allowed_units(db, current_user)
    if allowed is not None and asset.unit_name not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Unit-scoped privacy restricts access to this asset",
        )
    return predict_asset_risk(db, asset)


@router.post("/readiness/plan", status_code=status.HTTP_201_CREATED)
def plan_resource_readiness(
    payload: ResourcePlanRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    if any(v < 0 or v > 100 for v in payload.requirements.values()):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Requested asset counts must be between 0 and 100",
        )
    if sum(payload.requirements.values()) <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Request at least one asset in requirements",
        )
    return create_resource_readiness_plan(
        db,
        title=payload.title.strip(),
        requirements=payload.requirements,
        duration_days=payload.duration_days,
        current_user=current_user,
    )


@router.get("/readiness/plans")
def list_resource_plans(
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    rows = (
        db.query(ResourcePlan)
        .order_by(ResourcePlan.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": r.id,
            "created_by_name": r.created_by_name,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            **json.loads(r.result_json),
        }
        for r in rows
    ]


@router.get("/inventory/forecast")
def get_inventory_forecast(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return compute_30day_forecast(db)


@router.get("/inventory/forecast/alerts/stream")
async def stream_forecast_alerts(
    current_user: User = Depends(require_commander),
):
    """SSE stream emitting 30-day low-stock forecast alerts for Commander."""

    async def event_generator():
        for _ in range(3):
            db = SessionLocal()
            try:
                fc = compute_30day_forecast(db)
                payload = json.dumps(
                    {
                        "alert_count": fc["alert_count"],
                        "shortfall_items_count": fc["shortfall_items_count"],
                        "alerts": fc["alerts"][:5],
                    }
                )
            finally:
                db.close()
            yield f"event: forecast_alert\ndata: {payload}\n\n"
            await asyncio.sleep(5)

    return StreamingResponse(event_generator(), media_type="text/event-stream")
