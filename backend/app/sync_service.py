from datetime import datetime, timezone
import json
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models import Asset, Fault, ProcessedOperation, SyncChangeLog, User
from app.schemas import (
    SyncConflictDetail,
    SyncOperationIn,
    SyncOperationResult,
)

VALID_SEVERITIES = {"low", "medium", "high", "critical"}
VALID_ASSET_STATUSES = {"operational", "faulty", "maintenance"}
VALID_FAULT_STATUSES = {"open", "in_progress", "resolved"}


def fault_to_dict(fault: Fault) -> dict[str, Any]:
    return {
        "id": fault.id,
        "asset_id": fault.asset_id,
        "asset_code": fault.asset.code if fault.asset else f"ID-{fault.asset_id}",
        "asset_name": fault.asset.name if fault.asset else "Unknown Asset",
        "title": fault.title,
        "description": fault.description,
        "severity": fault.severity,
        "status": fault.status,
        "reported_by_id": fault.reported_by_id,
        "reported_by_name": fault.reported_by_name,
        "created_at": fault.created_at.isoformat() if fault.created_at else None,
        "updated_at": fault.updated_at.isoformat() if fault.updated_at else None,
    }


def asset_to_dict(asset: Asset) -> dict[str, Any]:
    return {
        "id": asset.id,
        "code": asset.code,
        "name": asset.name,
        "asset_type": asset.asset_type,
        "status": asset.status,
        "unit_name": asset.unit_name,
        "latitude": asset.latitude,
        "longitude": asset.longitude,
        "heading": asset.heading,
        "speed_kmh": asset.speed_kmh,
        "version": asset.version,
        "last_updated": asset.last_updated.isoformat() if asset.last_updated else None,
        "created_at": asset.created_at.isoformat() if asset.created_at else None,
    }


def record_sync_change(
    db: Session,
    entity_type: str,
    entity_id: int,
    operation_type: str,
    version: int,
    data: dict[str, Any],
    now: datetime | None = None,
) -> SyncChangeLog:
    entry = SyncChangeLog(
        entity_type=entity_type,
        entity_id=entity_id,
        operation_type=operation_type,
        version=version,
        payload_json=json.dumps(data),
        created_at=now or datetime.now(timezone.utc),
    )
    db.add(entry)
    db.flush()
    return entry


def _duplicate_from_record(record: ProcessedOperation, local_id: str) -> SyncOperationResult:
    stored = json.loads(record.result_json)
    stored["status"] = "duplicate"
    stored["local_id"] = local_id
    return SyncOperationResult(**stored)


def process_sync_operation(
    db: Session,
    op: SyncOperationIn,
    current_user: User,
    batch_initial_versions: dict[int, int] | None = None,
) -> SyncOperationResult:
    existing = (
        db.query(ProcessedOperation)
        .filter(ProcessedOperation.op_id == op.op_id)
        .first()
    )
    if existing:
        return _duplicate_from_record(existing, op.local_id)

    now = datetime.now(timezone.utc)

    try:
        if op.operation_type == "CREATE_FAULT":
            return _handle_create_fault(
                db, op, current_user, now, batch_initial_versions=batch_initial_versions
            )
        if op.operation_type == "UPDATE_ASSET_STATUS":
            return _handle_update_asset_status(db, op, current_user, now)
        if op.operation_type == "UPDATE_FAULT_STATUS":
            return _handle_update_fault_status(db, op, current_user, now)
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error=f"Unsupported operation_type: {op.operation_type}",
        )
    except IntegrityError:
        db.rollback()
        existing = (
            db.query(ProcessedOperation)
            .filter(ProcessedOperation.op_id == op.op_id)
            .first()
        )
        if existing:
            return _duplicate_from_record(existing, op.local_id)
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="retryable_error",
            error="Concurrent write conflict; please retry",
        )
    except Exception as exc:
        db.rollback()
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="retryable_error",
            error=str(exc),
        )


def _handle_create_fault(
    db: Session,
    op: SyncOperationIn,
    current_user: User,
    now: datetime,
    batch_initial_versions: dict[int, int] | None = None,
) -> SyncOperationResult:
    asset_id = op.asset_id or op.payload.get("asset_id")
    if not isinstance(asset_id, int):
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error="Valid integer asset_id is required",
        )

    title = str(op.payload.get("title", "")).strip()
    description = str(op.payload.get("description", "")).strip()
    severity = str(op.payload.get("severity", "medium")).strip()

    if len(title) < 3 or len(title) > 200:
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error="Fault title must be between 3 and 200 characters",
        )
    if len(description) < 3 or len(description) > 2000:
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error="Fault description must be between 3 and 2000 characters",
        )
    if severity not in VALID_SEVERITIES:
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error=f"Invalid severity '{severity}'",
        )

    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error="Target asset not found",
        )

    initial_version = (
        batch_initial_versions.setdefault(asset.id, asset.version)
        if batch_initial_versions is not None
        else asset.version
    )
    if op.base_version is not None and op.base_version != initial_version:
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="conflict",
            server_id=asset.id,
            server_version=asset.version,
            conflict=SyncConflictDetail(
                local_version=op.base_version,
                server_version=asset.version,
                reason=f"Asset {asset.code} changed on server (local v{op.base_version} vs server v{asset.version})",
                suggested_action="Review current server asset state and retry with latest version",
                server_data=asset_to_dict(asset),
            ),
        )

    fault = Fault(
        asset_id=asset.id,
        title=title,
        description=description,
        severity=severity,
        status="open",
        reported_by_id=current_user.id,
        reported_by_name=current_user.full_name,
        created_at=now,
        updated_at=now,
    )
    db.add(fault)
    db.flush()

    if asset.status == "operational":
        asset.status = "faulty"
        asset.speed_kmh = 0.0
        asset.version += 1
        asset.last_updated = now
        record_sync_change(
            db, "asset", asset.id, "UPDATE_ASSET", asset.version, asset_to_dict(asset), now
        )

    fault_loaded = (
        db.query(Fault).options(joinedload(Fault.asset)).filter(Fault.id == fault.id).first()
    )
    entity_data = fault_to_dict(fault_loaded)
    change = record_sync_change(
        db, "fault", fault.id, "CREATE_FAULT", 1, entity_data, now
    )

    result = SyncOperationResult(
        op_id=op.op_id,
        local_id=op.local_id,
        status="accepted",
        server_id=fault.id,
        server_version=asset.version,
        seq=change.seq,
        entity=entity_data,
    )
    db.add(
        ProcessedOperation(
            op_id=op.op_id,
            user_id=current_user.id,
            result_json=result.model_dump_json(),
            processed_at=now,
        )
    )
    db.commit()
    return result


def _handle_update_asset_status(
    db: Session, op: SyncOperationIn, current_user: User, now: datetime
) -> SyncOperationResult:
    if current_user.role != "commander":
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error="Commander authorization required to update asset status",
        )

    asset_id = op.asset_id or op.payload.get("asset_id")
    new_status = str(op.payload.get("status", "")).strip()
    if not isinstance(asset_id, int) or new_status not in VALID_ASSET_STATUSES:
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error="Valid asset_id and status are required",
        )

    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error="Asset not found",
        )

    initial_version = (
        batch_initial_versions.setdefault(asset.id, asset.version)
        if batch_initial_versions is not None
        else asset.version
    )
    if op.base_version is not None and op.base_version != initial_version:
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="conflict",
            server_id=asset.id,
            server_version=asset.version,
            conflict=SyncConflictDetail(
                local_version=op.base_version,
                server_version=asset.version,
                reason=f"Asset {asset.code} was updated on server (local v{op.base_version} vs server v{asset.version})",
                suggested_action="Accept server state or retry with updated version",
                server_data=asset_to_dict(asset),
            ),
        )

    asset.status = new_status
    asset.version += 1
    asset.last_updated = now
    entity_data = asset_to_dict(asset)
    change = record_sync_change(
        db, "asset", asset.id, "UPDATE_ASSET", asset.version, entity_data, now
    )

    result = SyncOperationResult(
        op_id=op.op_id,
        local_id=op.local_id,
        status="accepted",
        server_id=asset.id,
        server_version=asset.version,
        seq=change.seq,
        entity=entity_data,
    )
    db.add(
        ProcessedOperation(
            op_id=op.op_id,
            user_id=current_user.id,
            result_json=result.model_dump_json(),
            processed_at=now,
        )
    )
    db.commit()
    return result


def _handle_update_fault_status(
    db: Session, op: SyncOperationIn, current_user: User, now: datetime
) -> SyncOperationResult:
    if current_user.role != "commander":
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error="Commander authorization required to update fault status",
        )

    fault_id = op.payload.get("fault_id")
    new_status = str(op.payload.get("status", "")).strip()
    if not isinstance(fault_id, int) or new_status not in VALID_FAULT_STATUSES:
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error="Valid fault_id and status are required",
        )

    fault = db.query(Fault).options(joinedload(Fault.asset)).filter(Fault.id == fault_id).first()
    if not fault:
        return SyncOperationResult(
            op_id=op.op_id,
            local_id=op.local_id,
            status="rejected",
            error="Fault not found",
        )

    fault.status = new_status
    fault.updated_at = now
    if new_status == "resolved" and fault.asset and fault.asset.status == "faulty":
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

    entity_data = fault_to_dict(fault)
    change = record_sync_change(
        db, "fault", fault.id, "UPDATE_FAULT", 1, entity_data, now
    )

    result = SyncOperationResult(
        op_id=op.op_id,
        local_id=op.local_id,
        status="accepted",
        server_id=fault.id,
        server_version=fault.asset.version if fault.asset else 1,
        seq=change.seq,
        entity=entity_data,
    )
    db.add(
        ProcessedOperation(
            op_id=op.op_id,
            user_id=current_user.id,
            result_json=result.model_dump_json(),
            processed_at=now,
        )
    )
    db.commit()
    return result
