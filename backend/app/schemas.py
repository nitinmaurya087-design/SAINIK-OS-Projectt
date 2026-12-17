from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field, field_validator


AssetStatus = Literal["operational", "faulty", "maintenance"]
FaultSeverity = Literal["low", "medium", "high", "critical"]
FaultStatus = Literal["open", "in_progress", "resolved"]
UserRole = Literal["commander", "technician"]


class UserOut(BaseModel):
    id: int
    username: str
    email: str
    full_name: str
    role: str
    unit_name: str = "Alpha Squadron"
    is_active: bool

    model_config = {"from_attributes": True}


class LoginRequest(BaseModel):
    username: str
    password: str
    totp_code: Optional[str] = None


class CommanderSetupRequest(BaseModel):
    setup_secret: str = Field(..., min_length=1, max_length=128)
    email: str = Field(..., min_length=5, max_length=128)
    username: str = Field(..., min_length=3, max_length=64)
    full_name: str = Field(..., min_length=2, max_length=128)
    password: str = Field(..., min_length=8, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class AssetBase(BaseModel):
    code: str = Field(..., min_length=2, max_length=32)
    name: str = Field(..., min_length=2, max_length=128)
    asset_type: str = Field(..., min_length=2, max_length=64)
    status: AssetStatus = "operational"
    unit_name: str = Field(default="Alpha Squadron", max_length=64)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    heading: float = Field(default=0.0, ge=0.0, le=360.0)
    speed_kmh: float = Field(default=0.0, ge=0.0, le=500.0)


class AssetCreate(AssetBase):
    pass


class AssetUpdate(BaseModel):
    code: Optional[str] = Field(default=None, min_length=2, max_length=32)
    name: Optional[str] = Field(default=None, min_length=2, max_length=128)
    asset_type: Optional[str] = Field(default=None, min_length=2, max_length=64)
    status: Optional[AssetStatus] = None
    unit_name: Optional[str] = Field(default=None, max_length=64)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    heading: Optional[float] = Field(default=None, ge=0.0, le=360.0)
    speed_kmh: Optional[float] = Field(default=None, ge=0.0, le=500.0)


class AssetPositionUpdate(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    heading: Optional[float] = Field(default=None, ge=0.0, le=360.0)
    speed_kmh: Optional[float] = Field(default=None, ge=0.0, le=500.0)


class AssetOut(AssetBase):
    id: int
    version: int = 1
    last_updated: datetime
    created_at: datetime

    model_config = {"from_attributes": True}


class FaultCreate(BaseModel):
    asset_id: int
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=3, max_length=2000)
    severity: FaultSeverity = "medium"


class FaultUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=200)
    description: Optional[str] = Field(default=None, min_length=3, max_length=2000)
    severity: Optional[FaultSeverity] = None
    status: Optional[FaultStatus] = None


class FaultOut(BaseModel):
    id: int
    asset_id: int
    asset_code: str
    asset_name: str
    title: str
    description: str
    severity: str
    status: str
    reported_by_id: int
    reported_by_name: str
    created_at: datetime
    updated_at: datetime


class StatusBreakdownItem(BaseModel):
    status: str
    count: int


class DashboardSummary(BaseModel):
    total_assets: int
    operational_assets: int
    faulty_assets: int
    maintenance_assets: int
    open_faults: int
    open_critical_faults: int = 0
    low_stock_parts: int = 0
    out_of_stock_parts: int = 0
    maintenance_backlog: int = 0
    readiness_percentage: float
    readiness_score: float = 0.0
    readiness_status: str = "GREEN"
    readiness_formula: str = "(operational_assets / total_assets) * 100 [Demo Metric]"
    audit_chain_valid: bool = True
    status_breakdown: list[StatusBreakdownItem]
    recent_faults: list[FaultOut]
    recent_positions: list[AssetOut]


class InventoryItemBase(BaseModel):
    item_code: str = Field(..., min_length=2, max_length=32)
    name: str = Field(..., min_length=2, max_length=128)
    category: str = Field(default="Spare Part", min_length=2, max_length=64)
    is_spare_part: bool = True
    compatible_asset_types: str = Field(default="", max_length=256)
    description: str = Field(default="", max_length=1000)
    unit: str = Field(default="units", min_length=1, max_length=32)
    quantity_available: int = Field(default=0, ge=0)
    minimum_stock_level: int = Field(default=5, ge=0)
    location: str = Field(default="Forward Depot Alpha", max_length=128)
    unit_name: Optional[str] = Field(default=None, max_length=64)
    condition: Literal["serviceable", "inspected", "refurbished"] = "serviceable"


class InventoryItemCreate(InventoryItemBase):
    pass


class InventoryItemUpdate(BaseModel):
    item_code: Optional[str] = Field(default=None, min_length=2, max_length=32)
    name: Optional[str] = Field(default=None, min_length=2, max_length=128)
    category: Optional[str] = Field(default=None, min_length=2, max_length=64)
    is_spare_part: Optional[bool] = None
    compatible_asset_types: Optional[str] = Field(default=None, max_length=256)
    description: Optional[str] = Field(default=None, max_length=1000)
    unit: Optional[str] = Field(default=None, min_length=1, max_length=32)
    minimum_stock_level: Optional[int] = Field(default=None, ge=0)
    location: Optional[str] = Field(default=None, max_length=128)
    unit_name: Optional[str] = Field(default=None, max_length=64)
    condition: Optional[Literal["serviceable", "inspected", "refurbished"]] = None


class InventoryItemOut(InventoryItemBase):
    id: int
    reserved_quantity: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class StockAdjustRequest(BaseModel):
    quantity_delta: int = Field(...)
    notes: str = Field(default="", max_length=256)

    @field_validator("quantity_delta")
    @classmethod
    def _non_zero_delta(cls, v: int) -> int:
        if v == 0:
            raise ValueError("quantity_delta must not be zero")
        return v


class PartActionRequest(BaseModel):
    quantity: int = Field(..., gt=0)
    maintenance_id: Optional[int] = None
    notes: str = Field(default="", max_length=256)


class StockMovementOut(BaseModel):
    id: int
    item_id: int
    item_code: str = ""
    item_name: str = ""
    movement_type: str
    quantity_delta: int
    reference_type: Optional[str] = None
    reference_id: Optional[int] = None
    notes: str
    performed_by_id: int
    performed_by_name: str
    created_at: datetime


class MaintenanceCreate(BaseModel):
    asset_id: int
    fault_id: Optional[int] = None
    title: str = Field(..., min_length=3, max_length=200)
    notes: str = Field(default="", max_length=2000)


class MaintenanceUpdate(BaseModel):
    status: Literal["authorized", "in_progress", "completed"]
    notes: Optional[str] = Field(default=None, max_length=2000)


class MaintenanceOut(BaseModel):
    id: int
    asset_id: int
    asset_code: str
    asset_name: str
    fault_id: Optional[int] = None
    title: str
    notes: str
    status: str
    authorized_by_id: int
    authorized_by_name: str
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None


SyncOperationType = Literal["CREATE_FAULT", "UPDATE_FAULT_STATUS", "UPDATE_ASSET_STATUS"]
SyncResultStatus = Literal["accepted", "duplicate", "conflict", "rejected", "retryable_error"]


class SyncOperationIn(BaseModel):
    op_id: str = Field(..., min_length=8, max_length=64)
    operation_type: SyncOperationType
    entity_type: Literal["fault", "asset"]
    local_id: str = Field(..., min_length=1, max_length=64)
    asset_id: Optional[int] = None
    base_version: Optional[int] = None
    payload: dict[str, Any]
    client_ts: Optional[str] = None


class SyncPushRequest(BaseModel):
    operations: list[SyncOperationIn] = Field(..., min_length=1, max_length=50)


class SyncConflictDetail(BaseModel):
    local_version: Optional[int] = None
    server_version: int
    reason: str
    suggested_action: str
    server_data: Optional[dict[str, Any]] = None


class SyncOperationResult(BaseModel):
    op_id: str
    local_id: str
    status: SyncResultStatus
    server_id: Optional[int] = None
    server_version: Optional[int] = None
    seq: Optional[int] = None
    error: Optional[str] = None
    conflict: Optional[SyncConflictDetail] = None
    entity: Optional[dict[str, Any]] = None


class SyncPushResponse(BaseModel):
    results: list[SyncOperationResult]


class SyncChangeItem(BaseModel):
    seq: int
    entity_type: str
    entity_id: int
    operation_type: str
    version: int
    timestamp: datetime
    data: dict[str, Any]


class SyncPullResponse(BaseModel):
    changes: list[SyncChangeItem]
    next_cursor: int
    has_more: bool
