from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
import json
import logging
import os
from pathlib import Path
import resource
import sys
import threading
import time
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field as PydanticField
from sqlalchemy import or_, text
from sqlalchemy.orm import Session, joinedload

from app.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    require_commander,
    verify_password,
)
from app.audit_service import append_audit_log, verify_audit_chain
from app.config import settings, validate_runtime_security
from app.database import SessionLocal, ensure_schema_upgrades, get_db
from app.models import Asset, ContactRequest, Fault, InventoryItem, LoginEvent, MaintenanceRecord, SyncChangeLog, User, VisibilityGrant
from app.readiness import calculate_readiness
from app.routers_enterprise import router as enterprise_router
from app.routers_gis import router as gis_router
from app.routers_reports import router as reports_router
from app.intelligence.router import router as intelligence_router
from app.intelligence.predictive import invalidate_risk_cache
from app.intelligence.totp import verify_totp_code
from app.schemas import (
    AssetCreate,
    AssetOut,
    AssetPositionUpdate,
    AssetUpdate,
    CommanderSetupRequest,
    DashboardSummary,
    FaultCreate,
    FaultOut,
    FaultUpdate,
    LoginRequest,
    StatusBreakdownItem,
    SyncChangeItem,
    SyncPullResponse,
    SyncPushRequest,
    SyncPushResponse,
    TokenResponse,
    UserOut,
)
from app.seed import seed_database
from app.routers_inventory import router as inventory_router
from app.sync_service import (
    asset_to_dict,
    fault_to_dict,
    process_sync_operation,
    record_sync_change,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    validate_runtime_security(settings)
    ensure_schema_upgrades()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(title=settings.APP_NAME, version="1.0.0", lifespan=lifespan)

origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(intelligence_router)
app.include_router(enterprise_router)
app.include_router(inventory_router)
app.include_router(gis_router)
app.include_router(reports_router)

_logger = logging.getLogger("sainik_os")
if not _logger.handlers:
    logging.basicConfig(level=logging.INFO, format="%(message)s")

_login_attempts: dict[str, deque[float]] = defaultdict(deque)
_contact_attempts: dict[str, deque[float]] = defaultdict(deque)


@app.middleware("http")
async def security_and_logging_middleware(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    duration_ms = round((time.perf_counter() - start) * 1000, 1)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=(self)"
    _logger.info(
        json.dumps(
            {
                "event": "http_request",
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "duration_ms": duration_ms,
            }
        )
    )
    return response


def _fault_to_out(fault: Fault) -> FaultOut:
    return FaultOut(
        id=fault.id,
        asset_id=fault.asset_id,
        asset_code=fault.asset.code if fault.asset else f"ID-{fault.asset_id}",
        asset_name=fault.asset.name if fault.asset else "Unknown Asset",
        title=fault.title,
        description=fault.description,
        severity=fault.severity,
        status=fault.status,
        reported_by_id=fault.reported_by_id,
        reported_by_name=fault.reported_by_name,
        created_at=fault.created_at,
        updated_at=fault.updated_at,
    )


_PROCESS_START_MONOTONIC = time.monotonic()


def _read_process_metrics() -> dict:
    """Collect lightweight process CPU, RSS memory, load average, and thread metrics."""
    usage = resource.getrusage(resource.RUSAGE_SELF)
    # macOS ru_maxrss is in bytes; Linux ru_maxrss is in kilobytes
    divisor = (1024 * 1024) if sys.platform == "darwin" else 1024
    peak_rss_mb = round(usage.ru_maxrss / divisor, 2)
    current_rss_mb = peak_rss_mb

    proc_status = Path("/proc/self/status")
    if proc_status.exists():
        try:
            for line in proc_status.read_text(encoding="utf-8").splitlines():
                if line.startswith("VmRSS:"):
                    kb = int(line.split()[1])
                    current_rss_mb = round(kb / 1024, 2)
                elif line.startswith("VmHWM:"):
                    kb = int(line.split()[1])
                    peak_rss_mb = round(kb / 1024, 2)
        except Exception:
            pass

    load_avg = None
    if hasattr(os, "getloadavg"):
        try:
            load_avg = [round(x, 2) for x in os.getloadavg()]
        except OSError:
            load_avg = None

    return {
        "uptime_seconds": round(time.monotonic() - _PROCESS_START_MONOTONIC, 1),
        "pid": os.getpid(),
        "memory_rss_mb": current_rss_mb,
        "memory_peak_rss_mb": peak_rss_mb,
        "cpu_user_seconds": round(usage.ru_utime, 3),
        "cpu_system_seconds": round(usage.ru_stime, 3),
        "load_avg_1m_5m_15m": load_avg,
        "active_threads": threading.active_count(),
    }


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    upload_path = Path(settings.UPLOAD_DIR)
    upload_path.mkdir(parents=True, exist_ok=True)
    return {
        "status": "ok" if db_ok else "degraded",
        "service": "sainik-os-api",
        "database": "connected" if db_ok else "error",
        "uploads_writable": os.access(upload_path, os.W_OK),
    }


@app.get("/security/diagnostics")
def get_system_diagnostics(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    metrics = _read_process_metrics()
    return {
        "service": "sainik-os-api",
        "database": "connected" if db_ok else "error",
        "email_delivery_configured": bool(
            settings.SMTP_HOST.strip() and settings.CONTACT_NOTIFY_TO.strip()
        ),
        **metrics,
        "container_scope_note": "Process-level metrics measured inside the API container; host/hypervisor metrics require Render paid plan.",
    }


@app.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    now_ts = time.time()
    # Periodically prune stale IP buckets to prevent unbounded memory growth
    if len(_login_attempts) > 512:
        stale_ips = [ip for ip, dq in _login_attempts.items() if not dq or now_ts - dq[-1] > 60]
        for ip in stale_ips:
            del _login_attempts[ip]
    bucket = _login_attempts[client_ip]
    while bucket and now_ts - bucket[0] > 60:
        bucket.popleft()
    if len(bucket) >= settings.LOGIN_RATE_LIMIT_PER_MIN:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Please wait a minute and retry.",
        )
    bucket.append(now_ts)
    user = (
        db.query(User)
        .filter(
            or_(User.username == payload.username, User.email == payload.username),
            User.is_active.is_(True),
        )
        .first()
    )
    if not user or not verify_password(payload.password, user.hashed_password):
        db.add(
            LoginEvent(
                user_id=user.id if user else None,
                username=payload.username[:64],
                outcome="failed",
                ip_address=client_ip[:64],
                detail="Invalid username or password",
            )
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    if getattr(user, "totp_enabled", False):
        if not payload.totp_code or not verify_totp_code(user.totp_secret or "", payload.totp_code):
            db.add(
                LoginEvent(
                    user_id=user.id,
                    username=user.username,
                    outcome="mfa_required",
                    ip_address=client_ip[:64],
                    detail="TOTP MFA code missing or invalid",
                )
            )
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Valid TOTP MFA code required",
            )
    db.add(
        LoginEvent(
            user_id=user.id,
            username=user.username,
            outcome="success",
            ip_address=client_ip[:64],
            detail=f"Authenticated ({user.role})",
        )
    )
    db.commit()
    token = create_access_token({"sub": str(user.id), "role": user.role})
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@app.get("/auth/me", response_model=UserOut)
def read_me(current_user: User = Depends(get_current_user)):
    return current_user


def _custom_commander_exists(db: Session) -> bool:
    return (
        db.query(User)
        .filter(
            User.role == "commander",
            User.is_active.is_(True),
            User.email != "commander@sainikos.local",
        )
        .first()
        is not None
    )


@app.get("/auth/setup-status")
def get_setup_status(db: Session = Depends(get_db)):
    return {
        "setup_configured": bool(settings.INITIAL_SETUP_SECRET.strip()),
        "custom_commander_exists": _custom_commander_exists(db),
    }


@app.post("/auth/setup-commander", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def setup_first_commander(payload: CommanderSetupRequest, db: Session = Depends(get_db)):
    import hmac

    configured_secret = settings.INITIAL_SETUP_SECRET.strip()
    if not configured_secret:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="One-time setup is disabled (INITIAL_SETUP_SECRET is not configured).",
        )
    if _custom_commander_exists(db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="One-time Commander setup has already been completed and is permanently disabled.",
        )
    if not hmac.compare_digest(payload.setup_secret, configured_secret):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid one-time setup secret.",
        )
    clean_email = payload.email.strip().lower()
    clean_username = payload.username.strip()
    if db.query(User).filter(or_(User.email == clean_email, User.username == clean_username)).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with that email or username already exists.",
        )
    new_cmd = User(
        username=clean_username,
        email=clean_email,
        full_name=payload.full_name.strip(),
        role="commander",
        unit_name="HQ Command",
        hashed_password=hash_password(payload.password),
        is_active=True,
    )
    db.add(new_cmd)
    db.flush()
    append_audit_log(
        db,
        action="FIRST_TIME_COMMANDER_PROVISIONED",
        entity_type="user",
        entity_id=str(new_cmd.id),
        actor_id=new_cmd.id,
        actor_name=new_cmd.full_name,
        details={"username": new_cmd.username, "email": new_cmd.email},
    )
    db.commit()
    db.refresh(new_cmd)
    token = create_access_token({"sub": str(new_cmd.id), "role": new_cmd.role})
    return TokenResponse(access_token=token, user=UserOut.model_validate(new_cmd))


@app.get("/assets", response_model=list[AssetOut])
def list_assets(
    search: Optional[str] = Query(default=None),
    asset_type: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    privacy_scope: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Asset)
    # Unit-level location privacy enforcement when strict mode enabled or unit scope requested
    if current_user.role != "commander" and (
        settings.PRIVACY_STRICT_UNIT_SCOPE or privacy_scope == "unit"
    ):
        now = datetime.now(timezone.utc)
        grants = (
            db.query(VisibilityGrant)
            .filter(VisibilityGrant.is_active.is_(True))
            .all()
        )
        allowed_units = {current_user.unit_name}
        for g in grants:
            exp = g.expires_at if g.expires_at.tzinfo else g.expires_at.replace(tzinfo=timezone.utc)
            if exp > now:
                allowed_units.add(g.unit_name)
        query = query.filter(Asset.unit_name.in_(allowed_units))
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(or_(Asset.code.ilike(term), Asset.name.ilike(term), Asset.unit_name.ilike(term)))
    if asset_type and asset_type != "all":
        query = query.filter(Asset.asset_type == asset_type)
    if status_filter and status_filter != "all":
        query = query.filter(Asset.status == status_filter)
    return query.order_by(Asset.code.asc()).all()


@app.get("/assets/{asset_id}", response_model=AssetOut)
def get_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")
    if current_user.role != "commander" and settings.PRIVACY_STRICT_UNIT_SCOPE:
        now = datetime.now(timezone.utc)
        allowed_units = {current_user.unit_name}
        grants = db.query(VisibilityGrant).filter(VisibilityGrant.is_active.is_(True)).all()
        for g in grants:
            exp = g.expires_at if g.expires_at.tzinfo else g.expires_at.replace(tzinfo=timezone.utc)
            if exp > now:
                allowed_units.add(g.unit_name)
        if asset.unit_name not in allowed_units:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unit-scoped privacy restricts access to this asset")
    return asset


@app.post("/assets", response_model=AssetOut, status_code=status.HTTP_201_CREATED)
def create_asset(
    payload: AssetCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    existing = db.query(Asset).filter(Asset.code == payload.code).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Asset code '{payload.code}' already exists",
        )
    now = datetime.now(timezone.utc)
    asset = Asset(**payload.model_dump(), last_updated=now, created_at=now)
    db.add(asset)
    db.commit()
    db.refresh(asset)
    invalidate_risk_cache()
    return asset


@app.put("/assets/{asset_id}", response_model=AssetOut)
@app.patch("/assets/{asset_id}", response_model=AssetOut)
def update_asset(
    asset_id: int,
    payload: AssetUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")
    updates = payload.model_dump(exclude_unset=True)
    if "code" in updates and updates["code"] != asset.code:
        dup = db.query(Asset).filter(Asset.code == updates["code"]).first()
        if dup:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Asset code already exists")
    for k, v in updates.items():
        setattr(asset, k, v)
    asset.version += 1
    now = datetime.now(timezone.utc)
    asset.last_updated = now
    db.flush()
    record_sync_change(db, "asset", asset.id, "UPDATE_ASSET", asset.version, asset_to_dict(asset), now)
    db.commit()
    db.refresh(asset)
    invalidate_risk_cache()
    return asset


@app.post("/assets/{asset_id}/position", response_model=AssetOut)
def update_asset_position(
    asset_id: int,
    payload: AssetPositionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")
    if current_user.role != "commander" and settings.PRIVACY_STRICT_UNIT_SCOPE and asset.unit_name != current_user.unit_name:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unit-scoped privacy restricts updating this asset")
    asset.latitude = payload.latitude
    asset.longitude = payload.longitude
    if payload.heading is not None:
        asset.heading = payload.heading
    if payload.speed_kmh is not None:
        asset.speed_kmh = payload.speed_kmh
    asset.last_updated = datetime.now(timezone.utc)
    db.commit()
    db.refresh(asset)
    return asset


@app.delete("/assets/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_asset(
    asset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")
    db.delete(asset)
    db.commit()
    invalidate_risk_cache()


@app.get("/faults", response_model=list[FaultOut])
def list_faults(
    search: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    asset_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Fault).options(joinedload(Fault.asset))
    if asset_id is not None:
        query = query.filter(Fault.asset_id == asset_id)
    if severity and severity != "all":
        query = query.filter(Fault.severity == severity)
    if status_filter and status_filter != "all":
        query = query.filter(Fault.status == status_filter)
    if search:
        term = f"%{search.strip()}%"
        query = query.join(Asset).filter(
            or_(
                Fault.title.ilike(term),
                Fault.description.ilike(term),
                Fault.reported_by_name.ilike(term),
                Asset.code.ilike(term),
                Asset.name.ilike(term),
            )
        )
    faults = query.order_by(Fault.created_at.desc()).all()
    return [_fault_to_out(f) for f in faults]


@app.get("/faults/{fault_id}", response_model=FaultOut)
def get_fault(
    fault_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    fault = db.query(Fault).options(joinedload(Fault.asset)).filter(Fault.id == fault_id).first()
    if not fault:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fault not found")
    return _fault_to_out(fault)


@app.post("/faults", response_model=FaultOut, status_code=status.HTTP_201_CREATED)
def create_fault(
    payload: FaultCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    asset = db.query(Asset).filter(Asset.id == payload.asset_id).first()
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")

    now = datetime.now(timezone.utc)
    fault = Fault(
        asset_id=payload.asset_id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        severity=payload.severity,
        status="open",
        reported_by_id=current_user.id,
        reported_by_name=current_user.full_name,
        created_at=now,
        updated_at=now,
    )
    db.add(fault)
    db.flush()
    append_audit_log(
        db,
        action="FAULT_CREATED",
        entity_type="fault",
        entity_id=fault.id,
        actor_id=current_user.id,
        actor_name=current_user.full_name,
        details={"asset_id": asset.id, "title": fault.title, "severity": fault.severity},
    )
    if asset.status == "operational":
        asset.status = "faulty"
        asset.speed_kmh = 0.0
        asset.version += 1
        asset.last_updated = now
        record_sync_change(db, "asset", asset.id, "UPDATE_ASSET", asset.version, asset_to_dict(asset), now)
    db.flush()
    fault = db.query(Fault).options(joinedload(Fault.asset)).filter(Fault.id == fault.id).first()
    record_sync_change(db, "fault", fault.id, "CREATE_FAULT", 1, fault_to_dict(fault), now)
    db.commit()
    db.refresh(fault)
    invalidate_risk_cache()
    return _fault_to_out(fault)


@app.patch("/faults/{fault_id}", response_model=FaultOut)
def update_fault(
    fault_id: int,
    payload: FaultUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    fault = db.query(Fault).options(joinedload(Fault.asset)).filter(Fault.id == fault_id).first()
    if not fault:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Fault not found")

    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(fault, k, v)
    now = datetime.now(timezone.utc)
    fault.updated_at = now
    db.flush()

    if payload.status == "resolved" and fault.asset and fault.asset.status == "faulty":
        remaining_open = (
            db.query(Fault)
            .filter(
                Fault.asset_id == fault.asset_id,
                Fault.id != fault.id,
                Fault.status != "resolved",
            )
            .count()
        )
        if remaining_open == 0:
            fault.asset.status = "operational"
            fault.asset.version += 1
            fault.asset.last_updated = now
            record_sync_change(
                db,
                "asset",
                fault.asset.id,
                "UPDATE_ASSET",
                fault.asset.version,
                asset_to_dict(fault.asset),
                now,
            )

    record_sync_change(db, "fault", fault.id, "UPDATE_FAULT", 1, fault_to_dict(fault), now)
    db.commit()
    db.refresh(fault)
    invalidate_risk_cache()
    return _fault_to_out(fault)


@app.get("/dashboard/summary", response_model=DashboardSummary)
def get_dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    r = calculate_readiness(db)
    audit_status = verify_audit_chain(db)

    recent_faults = (
        db.query(Fault)
        .options(joinedload(Fault.asset))
        .order_by(Fault.created_at.desc())
        .limit(6)
        .all()
    )
    recent_positions = (
        db.query(Asset)
        .order_by(Asset.last_updated.desc())
        .limit(6)
        .all()
    )

    return DashboardSummary(
        total_assets=r["total_assets"],
        operational_assets=r["operational_assets"],
        faulty_assets=r["faulty_assets"],
        maintenance_assets=r["maintenance_assets"],
        open_faults=r["open_faults"],
        open_critical_faults=r["open_critical_faults"],
        low_stock_parts=r["low_stock_parts"],
        out_of_stock_parts=r["out_of_stock_parts"],
        maintenance_backlog=r["maintenance_backlog"],
        readiness_percentage=r["readiness_percentage"],
        readiness_score=r["readiness_score"],
        readiness_status=r["readiness_status"],
        readiness_formula=r["readiness_formula"],
        audit_chain_valid=audit_status["valid"],
        status_breakdown=[
            StatusBreakdownItem(status="operational", count=r["operational_assets"]),
            StatusBreakdownItem(status="faulty", count=r["faulty_assets"]),
            StatusBreakdownItem(status="maintenance", count=r["maintenance_assets"]),
        ],
        recent_faults=[_fault_to_out(f) for f in recent_faults],
        recent_positions=[AssetOut.model_validate(a) for a in recent_positions],
    )


@app.post("/sync/push", response_model=SyncPushResponse)
def sync_push(
    payload: SyncPushRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    batch_initial_versions: dict[int, int] = {}
    results = [
        process_sync_operation(
            db, op, current_user, batch_initial_versions=batch_initial_versions
        )
        for op in payload.operations
    ]
    invalidate_risk_cache()
    return SyncPushResponse(results=results)


@app.get("/sync/pull", response_model=SyncPullResponse)
def sync_pull(
    since: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(SyncChangeLog)
        .filter(SyncChangeLog.seq > since)
        .order_by(SyncChangeLog.seq.asc())
        .limit(limit + 1)
        .all()
    )
    has_more = len(rows) > limit
    batch = rows[:limit]
    changes = [
        SyncChangeItem(
            seq=row.seq,
            entity_type=row.entity_type,
            entity_id=row.entity_id,
            operation_type=row.operation_type,
            version=row.version,
            timestamp=row.created_at,
            data=json.loads(row.payload_json),
        )
        for row in batch
    ]
    next_cursor = batch[-1].seq if batch else since
    return SyncPullResponse(changes=changes, next_cursor=next_cursor, has_more=has_more)


class PublicContactIn(BaseModel):
    full_name: str = PydanticField(..., min_length=2, max_length=128)
    email: str = PydanticField(..., min_length=5, max_length=128)
    organization: str = PydanticField(default="", max_length=128)
    mission_scope: str = PydanticField(default="Command & Control Evaluation", max_length=128)
    message: str = PydanticField(..., min_length=10, max_length=2000)


def _send_contact_notification_email(row: ContactRequest) -> tuple[bool, bool]:
    """Attempt provider-backed SMTP notification only when explicitly configured."""
    configured = bool(settings.SMTP_HOST.strip() and settings.CONTACT_NOTIFY_TO.strip())
    if not configured:
        return False, False
    import smtplib
    from email.message import EmailMessage

    msg = EmailMessage()
    msg["Subject"] = f"[SAINIK OS] Contact Request {row.reference_id}"
    msg["From"] = settings.SMTP_FROM.strip() or settings.SMTP_USER.strip() or "noreply@sainik-os.local"
    msg["To"] = settings.CONTACT_NOTIFY_TO.strip()
    msg.set_content(
        f"Reference: {row.reference_id}\n"
        f"Name: {row.full_name}\n"
        f"Email: {row.email}\n"
        f"Organization: {row.organization}\n"
        f"Scope: {row.mission_scope}\n\n"
        f"Message:\n{row.message}\n"
    )
    try:
        host = settings.SMTP_HOST.strip()
        if settings.SMTP_USE_SSL:
            with smtplib.SMTP_SSL(host, settings.SMTP_PORT, timeout=8) as smtp:
                if settings.SMTP_USER.strip() and settings.SMTP_PASSWORD:
                    smtp.login(settings.SMTP_USER.strip(), settings.SMTP_PASSWORD)
                smtp.send_message(msg)
        else:
            with smtplib.SMTP(host, settings.SMTP_PORT, timeout=8) as smtp:
                if settings.SMTP_USE_TLS:
                    smtp.starttls()
                if settings.SMTP_USER.strip() and settings.SMTP_PASSWORD:
                    smtp.login(settings.SMTP_USER.strip(), settings.SMTP_PASSWORD)
                smtp.send_message(msg)
        _logger.info("Contact notification email sent for %s", row.reference_id)
        return True, True
    except Exception as exc:
        _logger.warning(
            "Contact notification email failed for %s: %s",
            row.reference_id,
            type(exc).__name__,
        )
        return True, False


@app.post("/public/contact", status_code=status.HTTP_201_CREATED)
def submit_public_contact(
    payload: PublicContactIn,
    request: Request,
    db: Session = Depends(get_db),
):
    clean_email = payload.email.strip()
    clean_message = payload.message.strip()
    if "@" not in clean_email or "." not in clean_email.split("@")[-1]:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Invalid email address")

    client_ip = request.client.host if request.client else "unknown"
    now_ts = time.time()
    bucket = _contact_attempts[client_ip]
    while bucket and now_ts - bucket[0] > 300:
        bucket.popleft()
    if len(bucket) >= 5:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many contact requests. Please wait a few minutes before retrying.",
        )
    bucket.append(now_ts)

    # Duplicate-submission protection within a 10-minute window
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=10)
    existing = (
        db.query(ContactRequest)
        .filter(
            ContactRequest.email == clean_email,
            ContactRequest.message == clean_message,
            ContactRequest.created_at >= cutoff,
        )
        .order_by(ContactRequest.created_at.desc())
        .first()
    )
    if existing:
        configured = bool(settings.SMTP_HOST.strip() and settings.CONTACT_NOTIFY_TO.strip())
        return {
            "reference_id": existing.reference_id,
            "persisted": True,
            "duplicate": True,
            "email_delivery_configured": configured,
            "email_sent": False,
            "message": f"Duplicate request detected; existing reference {existing.reference_id} retained.",
        }

    import uuid
    ref_id = f"SNK-REQ-{uuid.uuid4().hex[:8].upper()}"
    row = ContactRequest(
        reference_id=ref_id,
        full_name=payload.full_name.strip(),
        email=clean_email,
        organization=payload.organization.strip(),
        mission_scope=payload.mission_scope.strip() or "Command & Control Evaluation",
        message=clean_message,
        ip_address=client_ip,
    )
    db.add(row)
    db.commit()
    email_configured, email_sent = _send_contact_notification_email(row)
    email_status = "sent" if email_sent else ("failed" if email_configured else "unconfigured")
    return {
        "reference_id": ref_id,
        "persisted": True,
        "duplicate": False,
        "email_delivery_configured": email_configured,
        "email_sent": email_sent,
        "email_status": email_status,
        "message": (
            "Evaluation request saved and notification dispatched."
            if email_sent
            else (
                "Evaluation request saved to Command Operations database; email notification delivery failed."
                if email_configured
                else "Evaluation request saved to Command Operations database. Outbound email delivery is not configured in this environment."
            )
        ),
    }


@app.get("/public/contact")
def list_public_contact_requests(
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    rows = db.query(ContactRequest).order_by(ContactRequest.created_at.desc()).limit(limit).all()
    return [
        {
            "id": r.id,
            "reference_id": r.reference_id,
            "full_name": r.full_name,
            "email": r.email,
            "organization": r.organization,
            "mission_scope": r.mission_scope,
            "message": r.message,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]
