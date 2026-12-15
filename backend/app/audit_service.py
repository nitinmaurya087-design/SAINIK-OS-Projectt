from datetime import datetime, timezone
import hashlib
import json
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models import AuditLog

GENESIS_HASH = "0" * 64


def compute_entry_hash(
    prev_hash: str,
    action: str,
    entity_type: str,
    entity_id: str,
    actor_name: str,
    details_json: str,
    created_at_iso: str,
) -> str:
    payload = json.dumps(
        {
            "prev_hash": prev_hash,
            "action": action,
            "entity_type": entity_type,
            "entity_id": entity_id,
            "actor_name": actor_name,
            "details_json": details_json,
            "created_at": created_at_iso,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def append_audit_log(
    db: Session,
    action: str,
    entity_type: str,
    entity_id: str | int,
    actor_id: Optional[int],
    actor_name: str,
    details: Optional[dict[str, Any]] = None,
) -> AuditLog:
    """Append a tamper-evident SHA-256 hash-chained audit record inside the caller's transaction."""
    last = db.query(AuditLog).order_by(AuditLog.id.desc()).first()
    prev_hash = last.entry_hash if last else GENESIS_HASH
    now = datetime.now(timezone.utc).replace(microsecond=0)
    created_iso = now.isoformat()
    details_json = json.dumps(details or {}, sort_keys=True, separators=(",", ":"))
    eid = str(entity_id)

    entry_hash = compute_entry_hash(
        prev_hash=prev_hash,
        action=action,
        entity_type=entity_type,
        entity_id=eid,
        actor_name=actor_name,
        details_json=details_json,
        created_at_iso=created_iso,
    )
    row = AuditLog(
        action=action,
        entity_type=entity_type,
        entity_id=eid,
        actor_id=actor_id,
        actor_name=actor_name,
        details_json=details_json,
        prev_hash=prev_hash,
        entry_hash=entry_hash,
        created_at=now,
    )
    db.add(row)
    db.flush()
    return row


def verify_audit_chain(db: Session) -> dict[str, Any]:
    """Recompute every SHA-256 hash from genesis to detect any tampering."""
    rows = db.query(AuditLog).order_by(AuditLog.id.asc()).all()
    expected_prev = GENESIS_HASH
    for row in rows:
        created_iso = (
            row.created_at.replace(tzinfo=timezone.utc, microsecond=0).isoformat()
            if row.created_at.tzinfo is None
            else row.created_at.astimezone(timezone.utc).replace(microsecond=0).isoformat()
        )
        recomputed = compute_entry_hash(
            prev_hash=expected_prev,
            action=row.action,
            entity_type=row.entity_type,
            entity_id=row.entity_id,
            actor_name=row.actor_name,
            details_json=row.details_json,
            created_at_iso=created_iso,
        )
        if row.prev_hash != expected_prev or row.entry_hash != recomputed:
            return {
                "valid": False,
                "total_entries": len(rows),
                "broken_at_id": row.id,
                "latest_hash": expected_prev,
            }
        expected_prev = row.entry_hash

    return {
        "valid": True,
        "total_entries": len(rows),
        "broken_at_id": None,
        "latest_hash": expected_prev,
    }
