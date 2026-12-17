import csv
from datetime import datetime, timezone
import io
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response, StreamingResponse
from sqlalchemy.orm import Session, joinedload

from app.audit_service import verify_audit_chain
from app.auth import get_allowed_units, get_current_user, require_commander
from app.config import settings
from app.database import get_db
from app.models import (
    Asset,
    AuditLog,
    Fault,
    InventoryItem,
    MaintenanceRecord,
    User,
    VisibilityGrant,
)
from app.readiness import calculate_readiness

router = APIRouter(prefix="/reports", tags=["reports"])


def _allowed_units_for_user(db: Session, user: User) -> Optional[set[str]]:
    return get_allowed_units(db, user)


def _parse_date_range(
    date_from: Optional[str], date_to: Optional[str]
) -> tuple[Optional[datetime], Optional[datetime]]:
    start_dt: Optional[datetime] = None
    end_dt: Optional[datetime] = None
    try:
        if date_from:
            s = date_from.strip()
            if len(s) == 10:
                start_dt = datetime.fromisoformat(f"{s}T00:00:00+00:00")
            else:
                dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
                start_dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        if date_to:
            s = date_to.strip()
            if len(s) == 10:
                end_dt = datetime.fromisoformat(f"{s}T23:59:59.999999+00:00")
            else:
                dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
                end_dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid date format. Use YYYY-MM-DD or ISO-8601.",
        )
    if start_dt and end_dt and start_dt > end_dt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="date_from must be before or equal to date_to",
        )
    return start_dt, end_dt


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _csv_response(filename: str, headers: list[str], rows: list[list[object]]) -> StreamingResponse:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(["" if v is None else v for v in row])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _escape_pdf_text(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace("(", "\\(")
        .replace(")", "\\)")
        .encode("latin-1", "replace")
        .decode("latin-1")
    )


def _build_simple_pdf(lines: list[str]) -> bytes:
    """Build a valid single-page PDF 1.4 document with pure Python (zero paid dependencies)."""
    content_ops = ["BT", "/F1 11 Tf", "50 760 Td", "15 TL"]
    for idx, line in enumerate(lines[:46]):
        escaped = _escape_pdf_text(line)
        if idx == 0:
            content_ops.append(f"({escaped}) Tj")
        else:
            content_ops.append(f"T* ({escaped}) Tj")
    content_ops.append("ET")
    stream_bytes = "\n".join(content_ops).encode("latin-1")

    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        (
            f"5 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("latin-1")
            + stream_bytes
            + b"\nendstream\nendobj\n"
        ),
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)
    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(offsets)}\n".encode("latin-1"))
    pdf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        pdf.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    pdf.extend(
        f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode(
            "latin-1"
        )
    )
    return bytes(pdf)


def _compute_report_summary(
    db: Session,
    current_user: User,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    unit_name: Optional[str] = None,
) -> dict:
    start_dt, end_dt = _parse_date_range(date_from, date_to)
    allowed_units = _allowed_units_for_user(db, current_user)

    asset_q = db.query(Asset)
    if allowed_units is not None:
        asset_q = asset_q.filter(Asset.unit_name.in_(allowed_units))
    if unit_name and unit_name != "all":
        asset_q = asset_q.filter(Asset.unit_name == unit_name)
    assets = asset_q.all()
    asset_ids = {a.id for a in assets}

    fault_q = db.query(Fault).options(joinedload(Fault.asset))
    if allowed_units is not None or (unit_name and unit_name != "all"):
        fault_q = fault_q.filter(Fault.asset_id.in_(asset_ids)) if asset_ids else fault_q.filter(Fault.id == -1)
    faults = fault_q.all()
    if start_dt or end_dt:
        filtered_faults = []
        for f in faults:
            created = _as_utc(f.created_at)
            if start_dt and created and created < start_dt:
                continue
            if end_dt and created and created > end_dt:
                continue
            filtered_faults.append(f)
        faults = filtered_faults

    maint_q = db.query(MaintenanceRecord)
    if allowed_units is not None or (unit_name and unit_name != "all"):
        maint_q = maint_q.filter(MaintenanceRecord.asset_id.in_(asset_ids)) if asset_ids else maint_q.filter(MaintenanceRecord.id == -1)
    maintenance_rows = maint_q.all()
    if start_dt or end_dt:
        filtered_maint = []
        for m in maintenance_rows:
            created = _as_utc(m.created_at)
            if start_dt and created and created < start_dt:
                continue
            if end_dt and created and created > end_dt:
                continue
            filtered_maint.append(m)
        maintenance_rows = filtered_maint

    inv_q = db.query(InventoryItem)
    if allowed_units is not None:
        inv_q = inv_q.filter(InventoryItem.unit_name.in_(allowed_units))
    if unit_name and unit_name != "all":
        inv_q = inv_q.filter(InventoryItem.unit_name == unit_name)
    inv_items = inv_q.all()
    readiness = calculate_readiness(db)

    audit_summary = (
        verify_audit_chain(db)
        if current_user.role == "commander"
        else {"restricted": True, "detail": "Commander role required for audit chain details"}
    )

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "generated_by": current_user.full_name,
        "role": current_user.role,
        "filters": {"date_from": date_from, "date_to": date_to, "unit_name": unit_name},
        "readiness": readiness,
        "assets": {
            "total": len(assets),
            "operational": sum(1 for a in assets if a.status == "operational"),
            "faulty": sum(1 for a in assets if a.status == "faulty"),
            "maintenance": sum(1 for a in assets if a.status == "maintenance"),
        },
        "faults": {
            "total": len(faults),
            "open": sum(1 for f in faults if f.status == "open"),
            "in_progress": sum(1 for f in faults if f.status == "in_progress"),
            "resolved": sum(1 for f in faults if f.status == "resolved"),
            "by_severity": {
                "low": sum(1 for f in faults if f.severity == "low"),
                "medium": sum(1 for f in faults if f.severity == "medium"),
                "high": sum(1 for f in faults if f.severity == "high"),
                "critical": sum(1 for f in faults if f.severity == "critical"),
            },
        },
        "maintenance": {
            "total": len(maintenance_rows),
            "scheduled": sum(1 for m in maintenance_rows if m.status == "authorized"),
            "in_progress": sum(1 for m in maintenance_rows if m.status == "in_progress"),
            "completed": sum(1 for m in maintenance_rows if m.status == "completed"),
        },
        "inventory": {
            "total_items": len(inv_items),
            "total_quantity": sum(i.quantity_available for i in inv_items),
            "low_stock_count": sum(
                1 for i in inv_items if 0 < i.quantity_available <= i.minimum_stock_level
            ),
            "out_of_stock_count": sum(1 for i in inv_items if i.quantity_available == 0),
        },
        "audit": audit_summary,
    }


@router.get("/summary")
def report_summary(
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    unit_name: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _compute_report_summary(db, current_user, date_from, date_to, unit_name)


@router.get("/export/assets.csv")
def export_assets_csv(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    asset_type: Optional[str] = Query(default=None),
    unit_name: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    allowed_units = _allowed_units_for_user(db, current_user)
    q = db.query(Asset)
    if allowed_units is not None:
        q = q.filter(Asset.unit_name.in_(allowed_units))
    if status_filter and status_filter != "all":
        q = q.filter(Asset.status == status_filter)
    if asset_type and asset_type != "all":
        q = q.filter(Asset.asset_type == asset_type)
    if unit_name and unit_name != "all":
        q = q.filter(Asset.unit_name == unit_name)
    assets = q.order_by(Asset.code.asc()).all()
    rows = [
        [
            a.id,
            a.code,
            a.name,
            a.asset_type,
            a.status,
            a.unit_name,
            a.latitude,
            a.longitude,
            a.speed_kmh,
            a.heading,
            a.version,
            a.last_updated.isoformat() if a.last_updated else "",
        ]
        for a in assets
    ]
    return _csv_response(
        "sainik-assets-report.csv",
        [
            "id",
            "code",
            "name",
            "asset_type",
            "status",
            "unit_name",
            "latitude",
            "longitude",
            "speed_kmh",
            "heading_deg",
            "version",
            "last_seen_at",
        ],
        rows,
    )


@router.get("/export/faults.csv")
def export_faults_csv(
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    start_dt, end_dt = _parse_date_range(date_from, date_to)
    allowed_units = _allowed_units_for_user(db, current_user)
    q = db.query(Fault).options(joinedload(Fault.asset))
    if severity and severity != "all":
        q = q.filter(Fault.severity == severity)
    if status_filter and status_filter != "all":
        q = q.filter(Fault.status == status_filter)
    faults = q.order_by(Fault.created_at.desc()).all()
    rows: list[list[object]] = []
    for f in faults:
        if allowed_units is not None and (not f.asset or f.asset.unit_name not in allowed_units):
            continue
        created = _as_utc(f.created_at)
        if start_dt and created and created < start_dt:
            continue
        if end_dt and created and created > end_dt:
            continue
        rows.append(
            [
                f.id,
                f.asset_id,
                f.asset.code if f.asset else "",
                f.asset.name if f.asset else "",
                f.title,
                f.severity,
                f.status,
                f.reported_by_name,
                f.created_at.isoformat() if f.created_at else "",
                f.updated_at.isoformat() if f.updated_at else "",
            ]
        )
    return _csv_response(
        "sainik-faults-report.csv",
        [
            "id",
            "asset_id",
            "asset_code",
            "asset_name",
            "title",
            "severity",
            "status",
            "reported_by_name",
            "created_at",
            "updated_at",
        ],
        rows,
    )


@router.get("/export/inventory.csv")
def export_inventory_csv(
    low_stock_only: bool = Query(default=False),
    unit_name: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    allowed_units = _allowed_units_for_user(db, current_user)
    inv_q = db.query(InventoryItem)
    if allowed_units is not None:
        inv_q = inv_q.filter(InventoryItem.unit_name.in_(allowed_units))
    if unit_name and unit_name != "all":
        inv_q = inv_q.filter(InventoryItem.unit_name == unit_name)
    items = inv_q.order_by(InventoryItem.item_code.asc()).all()
    rows: list[list[object]] = []
    for item in items:
        is_low = item.quantity_available <= item.minimum_stock_level
        if low_stock_only and not is_low:
            continue
        rows.append(
            [
                item.id,
                item.item_code,
                item.name,
                item.category,
                item.quantity_available,
                item.minimum_stock_level,
                "LOW" if is_low else "OK",
                item.unit,
                item.location,
                item.compatible_asset_types,
            ]
        )
    return _csv_response(
        "sainik-inventory-report.csv",
        [
            "id",
            "item_code",
            "name",
            "category",
            "quantity_available",
            "minimum_stock_level",
            "stock_state",
            "unit",
            "location",
            "compatible_asset_types",
        ],
        rows,
    )


@router.get("/export/maintenance.csv")
def export_maintenance_csv(
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    start_dt, end_dt = _parse_date_range(date_from, date_to)
    allowed_units = _allowed_units_for_user(db, current_user)
    q = db.query(MaintenanceRecord).options(joinedload(MaintenanceRecord.asset))
    if status_filter and status_filter != "all":
        q = q.filter(MaintenanceRecord.status == status_filter)
    records = q.order_by(MaintenanceRecord.created_at.desc()).all()
    rows: list[list[object]] = []
    for m in records:
        if allowed_units is not None and (not m.asset or m.asset.unit_name not in allowed_units):
            continue
        created = _as_utc(m.created_at)
        if start_dt and created and created < start_dt:
            continue
        if end_dt and created and created > end_dt:
            continue
        rows.append(
            [
                m.id,
                m.asset_id,
                m.asset.code if m.asset else "",
                m.asset.name if m.asset else "",
                m.fault_id,
                m.title,
                m.status,
                m.authorized_by_name,
                m.completed_at.isoformat() if m.completed_at else "",
                m.created_at.isoformat() if m.created_at else "",
            ]
        )
    return _csv_response(
        "sainik-maintenance-report.csv",
        [
            "id",
            "asset_id",
            "asset_code",
            "asset_name",
            "fault_id",
            "title",
            "status",
            "authorized_by_name",
            "completed_at",
            "created_at",
        ],
        rows,
    )


@router.get("/export/audit.csv")
def export_audit_csv(
    limit: int = Query(default=200, ge=1, le=1000),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_commander),
):
    logs = db.query(AuditLog).order_by(AuditLog.id.desc()).limit(limit).all()
    rows = [
        [
            r.id,
            r.action,
            r.entity_type,
            r.entity_id,
            r.actor_name,
            r.prev_hash,
            r.entry_hash,
            r.created_at.isoformat() if r.created_at else "",
        ]
        for r in logs
    ]
    return _csv_response(
        "sainik-audit-logs.csv",
        ["id", "action", "entity_type", "entity_id", "actor_name", "prev_hash", "entry_hash", "created_at"],
        rows,
    )


@router.get("/export/readiness.pdf")
def export_readiness_pdf(
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    unit_name: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    summary = _compute_report_summary(db, current_user, date_from, date_to, unit_name)
    r = summary["readiness"]
    a = summary["assets"]
    f = summary["faults"]
    m = summary["maintenance"]
    inv = summary["inventory"]
    aud = summary["audit"]

    lines = [
        "SAINIK OS - FLEET READINESS & OPERATIONS REPORT",
        f"Generated At (UTC): {summary['generated_at']}",
        f"Generated By: {summary['generated_by']} ({summary['role']})",
        f"Filters: date_from={date_from or 'ALL'} | date_to={date_to or 'ALL'} | unit={unit_name or 'ALL'}",
        "------------------------------------------------------------------------",
        f"READINESS SCORE: {r['readiness_score']} / 100  [{r['readiness_status']}]",
        f"FLEET STATUS: Total={a['total']} | Operational={a['operational']} | Faulty={a['faulty']} | Maintenance={a['maintenance']}",
        "------------------------------------------------------------------------",
        f"FAULTS SUMMARY: Total={f['total']} | Open={f['open']} | In Progress={f['in_progress']} | Resolved={f['resolved']}",
        (
            f"  Severity Breakdown: Critical={f['by_severity']['critical']} | "
            f"High={f['by_severity']['high']} | Medium={f['by_severity']['medium']} | Low={f['by_severity']['low']}"
        ),
        "------------------------------------------------------------------------",
        f"MAINTENANCE OPS: Total={m['total']} | Scheduled={m['scheduled']} | In Progress={m['in_progress']} | Completed={m['completed']}",
        f"INVENTORY STOCK: Items={inv['total_items']} | Total Units={inv['total_quantity']} | Low={inv['low_stock_count']} | Out={inv['out_of_stock_count']}",
        "------------------------------------------------------------------------",
        (
            f"AUDIT HASH CHAIN: Valid={aud['valid']} | Entries={aud['total_entries']}"
            if not aud.get("restricted")
            else "AUDIT HASH CHAIN: Restricted (Commander authorization required)"
        ),
    ]
    pdf_bytes = _build_simple_pdf(lines)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="sainik-readiness-report.pdf"'},
    )
