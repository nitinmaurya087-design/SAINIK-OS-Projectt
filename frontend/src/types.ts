export type UserRole = "commander" | "technician";

export interface User {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  unit_name?: string;
  is_active: boolean;
}

export type AssetStatus = "operational" | "faulty" | "maintenance";

export interface Asset {
  id: number;
  code: string;
  name: string;
  asset_type: string;
  status: AssetStatus;
  unit_name: string;
  latitude: number;
  longitude: number;
  heading: number;
  speed_kmh: number;
  version?: number;
  last_updated: string;
  created_at: string;
}

export interface AssetFormPayload {
  code: string;
  name: string;
  asset_type: string;
  status: AssetStatus;
  unit_name: string;
  latitude: number;
  longitude: number;
  heading: number;
  speed_kmh: number;
}

export type FaultSeverity = "low" | "medium" | "high" | "critical";
export type FaultStatus = "open" | "in_progress" | "resolved";

export interface Fault {
  id: number;
  asset_id: number;
  asset_code: string;
  asset_name: string;
  title: string;
  description: string;
  severity: FaultSeverity;
  status: FaultStatus;
  reported_by_id: number;
  reported_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface FaultCreatePayload {
  asset_id: number;
  title: string;
  description: string;
  severity: FaultSeverity;
}

export interface StatusBreakdownItem {
  status: AssetStatus;
  count: number;
}

export interface DashboardSummary {
  total_assets: number;
  operational_assets: number;
  faulty_assets: number;
  maintenance_assets: number;
  open_faults: number;
  open_critical_faults?: number;
  low_stock_parts?: number;
  out_of_stock_parts?: number;
  maintenance_backlog?: number;
  readiness_percentage: number;
  readiness_score?: number;
  readiness_status?: "GREEN" | "YELLOW" | "RED";
  readiness_formula?: string;
  audit_chain_valid?: boolean;
  status_breakdown: StatusBreakdownItem[];
  recent_faults: Fault[];
  recent_positions: Asset[];
}

export interface InventoryItem {
  id: number;
  item_code: string;
  name: string;
  category: string;
  is_spare_part: boolean;
  compatible_asset_types: string;
  description: string;
  unit: string;
  quantity_available: number;
  minimum_stock_level: number;
  reserved_quantity: number;
  location: string;
  condition: "serviceable" | "inspected" | "refurbished";
  created_at: string;
  updated_at: string;
}

export interface InventoryFormPayload {
  item_code: string;
  name: string;
  category: string;
  is_spare_part: boolean;
  compatible_asset_types: string;
  description: string;
  unit: string;
  quantity_available: number;
  minimum_stock_level: number;
  location: string;
  condition: "serviceable" | "inspected" | "refurbished";
}

export interface StockMovement {
  id: number;
  item_id: number;
  item_code: string;
  item_name: string;
  movement_type: string;
  quantity_delta: number;
  reference_type: string | null;
  reference_id: number | null;
  notes: string;
  performed_by_id: number;
  performed_by_name: string;
  created_at: string;
}

export interface MaintenanceRecord {
  id: number;
  asset_id: number;
  asset_code: string;
  asset_name: string;
  fault_id: number | null;
  title: string;
  notes: string;
  status: "authorized" | "in_progress" | "completed";
  authorized_by_id: number;
  authorized_by_name: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface AuditVerifyResult {
  valid: boolean;
  total_entries: number;
  broken_at_id: number | null;
  latest_hash: string;
}

export interface SparePartsRadarData {
  total_spare_parts: number;
  shortage_count: number;
  open_faults_by_asset_type: Record<string, number>;
  radar_series: {
    category: string;
    health_pct: number;
    available: number;
    minimum: number;
    low_or_out: number;
  }[];
  shortages: {
    id: number;
    item_code: string;
    name: string;
    category: string;
    quantity_available: number;
    minimum_stock_level: number;
    suggested_replenish: number;
    severity: "critical" | "warning";
    compatible_asset_types: string;
  }[];
}

export interface VisibilityGrant {
  id: number;
  unit_name: string;
  grant_type: "sos" | "exercise";
  reason: string;
  granted_by_name: string;
  expires_at: string;
  is_active: boolean;
  created_at: string;
}

export interface QrTokenResponse {
  asset_id: number;
  code: string;
  name: string;
  unit_name: string;
  sig: string;
  qr_payload: string;
}

export interface GeoAOI {
  id: number;
  name: string;
  aoi_type: "polygon" | "sector" | "zone";
  unit_name: string;
  geometry: {
    type: "Polygon" | "Point";
    coordinates: number[][][] | number[];
  };
  area_sq_km: number;
  center_lat: number;
  center_lon: number;
  notes: string;
  created_by_name: string;
  created_at: string;
}

export interface GeoAOIAnalysis {
  aoi_id: number;
  name: string;
  area_sq_km: number;
  assets_inside: number;
  operational_inside: number;
  faulty_inside: number;
  asset_codes: string[];
  ml_worker: {
    enabled: boolean;
    status: string;
    data?: unknown;
  };
}

export interface GISAdapterStatus {
  adapter: string;
  primary_db: string;
  geotwin_ml_enabled: boolean;
  geotwin_ml_reachable: boolean;
  geotwin_mysql_configured: boolean;
  capabilities: string[];
}
