import asyncio
from datetime import datetime, timezone
import json
from typing import Dict

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.audit_service import verify_audit_chain
from app.auth import get_current_user, require_commander
from app.config import settings
from app.database import SessionLocal, get_db
from app.intelligence.anomaly import detect_telemetry_anomalies
from app.intelligence.assistant import query_maintenance_assistant
from app.intelligence.forecast import compute_30day_forecast
from app.intelligence.photo_suggest import suggest_fault_from_photo_bytes
from app.intelligence.planner import create_resource_readiness_plan
from app.intelligence.predictive import list_top_risky_assets, predict_asset_risk
from app.intelligence.totp import generate_totp_secret, verify_totp_code
from app.intelligence.whatif import simulate_what_if_readiness
from app.models import Asset, LoginEvent, ResourcePlan, User, VisibilityGrant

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
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Requested asset counts must be between 0 and 100",
        )
    if sum(payload.requirements.values()) <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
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


class AssistantQueryRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=500)


class WhatIfRequest(BaseModel):
    unavailable_asset_ids: list[int] = Field(default_factory=list, max_length=50)


class TotpVerifyRequest(BaseModel):
    code: str = Field(..., min_length=6, max_length=10)


@router.post("/assistant/query")
def assistant_query(
    payload: AssistantQueryRequest,
    current_user: User = Depends(get_current_user),
):
    res = query_maintenance_assistant(current_user.id, payload.question)
    if res.get("rate_limited"):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=res["answer"],
        )
    return res


@router.post("/faults/suggest-from-photo")
async def suggest_fault_from_photo(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    allowed_types = {"image/jpeg", "image/png", "image/webp"}
    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only JPEG, PNG, or WEBP images are supported",
        )
    data = await file.read()
    if len(data) == 0 or len(data) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be between 1 byte and 5 MB",
        )
    return suggest_fault_from_photo_bytes(file.filename or "photo.jpg", file.content_type, data)


@router.get("/telemetry/anomalies")
def get_telemetry_anomalies(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return detect_telemetry_anomalies(db, record_audit=False)


@router.post("/telemetry/anomalies/scan")
def scan_telemetry_anomalies(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    return detect_telemetry_anomalies(db, record_audit=True, actor=current_user)


@router.post("/readiness/simulate")
def simulate_readiness_what_if(
    payload: WhatIfRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return simulate_what_if_readiness(db, payload.unavailable_asset_ids)


@router.get("/security/overview")
def security_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    audit_status = verify_audit_chain(db)
    events = (
        db.query(LoginEvent).order_by(LoginEvent.created_at.desc()).limit(25).all()
    )
    return {
        "audit_chain": audit_status,
        "totp_enabled": bool(current_user.totp_enabled),
        "login_rate_limit_per_min": settings.LOGIN_RATE_LIMIT_PER_MIN,
        "privacy_strict_unit_scope": settings.PRIVACY_STRICT_UNIT_SCOPE,
        "security_headers": [
            "X-Content-Type-Options: nosniff",
            "X-Frame-Options: DENY",
            "Referrer-Policy: strict-origin-when-cross-origin",
            "Permissions-Policy: camera=(self), microphone=(self), geolocation=(self)",
        ],
        "login_events": [
            {
                "id": ev.id,
                "username": ev.username,
                "outcome": ev.outcome,
                "ip_address": ev.ip_address,
                "detail": ev.detail,
                "created_at": ev.created_at.isoformat() if ev.created_at else None,
            }
            for ev in events
        ],
    }


@router.post("/security/totp/setup")
def setup_totp(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    secret = generate_totp_secret()
    current_user.totp_secret = secret
    current_user.totp_enabled = False
    db.commit()
    uri = f"otpauth://totp/SAINIK-OS:{current_user.username}?secret={secret}&issuer=SAINIK-OS"
    return {"secret": secret, "otpauth_uri": uri, "totp_enabled": False}


@router.post("/security/totp/enable")
def enable_totp(
    payload: TotpVerifyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not current_user.totp_secret or not verify_totp_code(current_user.totp_secret, payload.code):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid TOTP verification code",
        )
    current_user.totp_enabled = True
    db.commit()
    return {"totp_enabled": True}


@router.post("/security/totp/disable")
def disable_totp(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user.totp_enabled = False
    current_user.totp_secret = None
    db.commit()
    return {"totp_enabled": False}
