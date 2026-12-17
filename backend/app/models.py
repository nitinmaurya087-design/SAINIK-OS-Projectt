from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, index=True, nullable=False)
    email = Column(String(128), unique=True, index=True, nullable=False)
    full_name = Column(String(128), nullable=False)
    role = Column(String(32), nullable=False, default="technician")  # commander | technician
    unit_name = Column(String(64), nullable=False, default="Alpha Squadron")
    hashed_password = Column(String(256), nullable=False)
    totp_secret = Column(String(64), nullable=True)
    totp_enabled = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    reported_faults = relationship("Fault", back_populates="reporter")


class Asset(Base):
    __tablename__ = "assets"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(32), unique=True, index=True, nullable=False)
    name = Column(String(128), nullable=False)
    asset_type = Column(String(64), nullable=False)
    status = Column(String(32), nullable=False, default="operational")  # operational | faulty | maintenance
    unit_name = Column(String(64), nullable=False, default="Alpha Squadron")
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    heading = Column(Float, nullable=False, default=0.0)
    speed_kmh = Column(Float, nullable=False, default=0.0)
    version = Column(Integer, nullable=False, default=1)
    last_updated = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    faults = relationship("Fault", back_populates="asset", cascade="all, delete-orphan")


class Fault(Base):
    __tablename__ = "faults"

    id = Column(Integer, primary_key=True, index=True)
    asset_id = Column(Integer, ForeignKey("assets.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    severity = Column(String(32), nullable=False, default="medium")  # low | medium | high | critical
    status = Column(String(32), nullable=False, default="open")  # open | in_progress | resolved
    reported_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    reported_by_name = Column(String(128), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


    asset = relationship("Asset", back_populates="faults")
    reporter = relationship("User", back_populates="reported_faults")


class ProcessedOperation(Base):
    __tablename__ = "processed_operations"

    id = Column(Integer, primary_key=True, index=True)
    op_id = Column(String(64), unique=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    result_json = Column(Text, nullable=False)
    processed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class SyncChangeLog(Base):
    __tablename__ = "sync_change_logs"

    seq = Column(Integer, primary_key=True, autoincrement=True)
    entity_type = Column(String(32), nullable=False, index=True)
    entity_id = Column(Integer, nullable=False, index=True)
    operation_type = Column(String(32), nullable=False)
    version = Column(Integer, nullable=False, default=1)
    payload_json = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class InventoryItem(Base):
    __tablename__ = "inventory_items"

    id = Column(Integer, primary_key=True, index=True)
    item_code = Column(String(32), unique=True, index=True, nullable=False)
    name = Column(String(128), nullable=False)
    category = Column(String(64), nullable=False, default="Spare Part")
    is_spare_part = Column(Boolean, default=True, nullable=False)
    compatible_asset_types = Column(String(256), default="", nullable=False)
    description = Column(Text, default="", nullable=False)
    unit = Column(String(32), default="units", nullable=False)
    quantity_available = Column(Integer, default=0, nullable=False)
    minimum_stock_level = Column(Integer, default=5, nullable=False)
    reserved_quantity = Column(Integer, default=0, nullable=False)
    location = Column(String(128), default="Forward Depot Alpha", nullable=False)
    unit_name = Column(String(64), nullable=True, index=True)
    condition = Column(String(32), default="serviceable", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


    movements = relationship("StockMovement", back_populates="item", cascade="all, delete-orphan")


class StockMovement(Base):
    __tablename__ = "stock_movements"

    id = Column(Integer, primary_key=True, index=True)
    item_id = Column(Integer, ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    movement_type = Column(String(32), nullable=False)  # adjustment | reserve | release | issue | return
    quantity_delta = Column(Integer, nullable=False)
    reference_type = Column(String(32), nullable=True)
    reference_id = Column(Integer, nullable=True)
    notes = Column(String(256), default="", nullable=False)
    performed_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    performed_by_name = Column(String(128), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    item = relationship("InventoryItem", back_populates="movements")


class MaintenanceRecord(Base):
    __tablename__ = "maintenance_records"

    id = Column(Integer, primary_key=True, index=True)
    asset_id = Column(Integer, ForeignKey("assets.id", ondelete="CASCADE"), nullable=False, index=True)
    fault_id = Column(Integer, ForeignKey("faults.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    notes = Column(Text, default="", nullable=False)
    status = Column(String(32), default="authorized", nullable=False)  # authorized | in_progress | completed
    authorized_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    authorized_by_name = Column(String(128), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    completed_at = Column(DateTime(timezone=True), nullable=True)

    asset = relationship("Asset")
    fault = relationship("Fault")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    action = Column(String(64), nullable=False, index=True)
    entity_type = Column(String(32), nullable=False, index=True)
    entity_id = Column(String(64), nullable=False, default="")
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    actor_name = Column(String(128), nullable=False, default="System")
    details_json = Column(Text, nullable=False, default="{}")
    prev_hash = Column(String(64), nullable=False)
    entry_hash = Column(String(64), nullable=False, unique=True, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class FaultPhoto(Base):
    __tablename__ = "fault_photos"

    id = Column(Integer, primary_key=True, index=True)
    fault_id = Column(Integer, ForeignKey("faults.id", ondelete="CASCADE"), nullable=False, index=True)
    filename = Column(String(128), nullable=False, unique=True)
    original_name = Column(String(256), nullable=False)
    content_type = Column(String(64), nullable=False)
    size_bytes = Column(Integer, nullable=False)
    uploaded_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    uploaded_by_name = Column(String(128), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class VisibilityGrant(Base):
    __tablename__ = "visibility_grants"

    id = Column(Integer, primary_key=True, index=True)
    unit_name = Column(String(64), nullable=False, index=True)
    grant_type = Column(String(32), nullable=False, default="exercise")  # sos | exercise
    reason = Column(String(256), nullable=False)
    granted_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    granted_by_name = Column(String(128), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class GeoAOI(Base):
    __tablename__ = "geo_aois"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(128), nullable=False)
    aoi_type = Column(String(32), nullable=False, default="polygon")  # polygon | sector | zone
    unit_name = Column(String(64), nullable=False, default="Alpha Squadron")
    geometry_json = Column(Text, nullable=False)
    area_sq_km = Column(Float, nullable=False, default=0.0)
    center_lat = Column(Float, nullable=False)
    center_lon = Column(Float, nullable=False)
    notes = Column(String(256), nullable=False, default="")
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_by_name = Column(String(128), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class ResourcePlan(Base):
    __tablename__ = "resource_plans"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(128), nullable=False)
    duration_days = Column(Integer, nullable=False, default=7)
    requirements_json = Column(Text, nullable=False)
    readiness_score = Column(Float, nullable=False)
    verdict = Column(String(16), nullable=False)  # GO | CAUTION | NO-GO
    result_json = Column(Text, nullable=False)
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_by_name = Column(String(128), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AssetTypePart(Base):
    __tablename__ = "asset_type_parts"

    id = Column(Integer, primary_key=True, index=True)
    asset_type = Column(String(64), nullable=False, index=True)
    inventory_item_id = Column(
        Integer, ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    part_usage_rate = Column(Float, nullable=False, default=1.0)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    inventory_item = relationship("InventoryItem")


class LoginEvent(Base):
    __tablename__ = "login_events"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    username = Column(String(64), nullable=False, index=True)
    outcome = Column(String(32), nullable=False)  # success | failed | mfa_required
    ip_address = Column(String(64), nullable=False, default="unknown")
    detail = Column(String(256), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class ContactRequest(Base):
    __tablename__ = "contact_requests"

    id = Column(Integer, primary_key=True, index=True)
    reference_id = Column(String(32), unique=True, index=True, nullable=False)
    full_name = Column(String(128), nullable=False)
    email = Column(String(128), nullable=False)
    organization = Column(String(128), nullable=False, default="")
    mission_scope = Column(String(128), nullable=False, default="Command & Control Evaluation")
    message = Column(Text, nullable=False)
    ip_address = Column(String(64), nullable=False, default="unknown")
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
