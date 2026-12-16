import axios from "axios";
import type {
  Asset,
  AssetFormPayload,
  AuditVerifyResult,
  DashboardSummary,
  Fault,
  FaultCreatePayload,
  FaultStatus,
  GeoAOI,
  GeoAOIAnalysis,
  GISAdapterStatus,
  InventoryFormPayload,
  InventoryItem,
  MaintenanceRecord,
  QrTokenResponse,
  SparePartsRadarData,
  StockMovement,
  User,
  VisibilityGrant,
} from "../types";
import type {
  SyncOperationPushPayload,
  SyncPullResponse,
  SyncPushResponse,
} from "../sync/syncTypes";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? "http://127.0.0.1:8000" : "");

export const POLL_INTERVAL_MS = Number(
  import.meta.env.VITE_POLL_INTERVAL_MS || 3000
);

const TOKEN_KEY = "sainik_os_token";
const USER_KEY = "sainik_os_user";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredSession(token: string, user: User): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearStoredSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes("/auth/login")) {
      clearStoredSession();
      window.dispatchEvent(new Event("sainik:unauthorized"));
    }
    return Promise.reject(err);
  }
);

export function extractErrorMessage(err: unknown, fallback = "Request failed"): string {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      return detail
        .map((item: { loc?: unknown[]; msg?: string }) => {
          const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : null;
          return field ? `${String(field)}: ${item.msg ?? "Invalid value"}` : String(item.msg ?? "Invalid value");
        })
        .join("; ");
    }
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export const authApi = {
  async login(username: string, password: string, totp_code?: string) {
    const payload: { username: string; password: string; totp_code?: string } = {
      username,
      password,
    };
    if (totp_code && totp_code.trim()) {
      payload.totp_code = totp_code.trim();
    }
    const { data } = await apiClient.post<{
      access_token: string;
      token_type: string;
      user: User;
    }>("/auth/login", payload);
    return data;
  },
  async me() {
    const { data } = await apiClient.get<User>("/auth/me");
    return data;
  },
  async getSetupStatus() {
    const { data } = await apiClient.get<{
      setup_configured: boolean;
      custom_commander_exists: boolean;
    }>("/auth/setup-status");
    return data;
  },
  async setupCommander(payload: {
    setup_secret: string;
    email: string;
    username: string;
    full_name: string;
    password: string;
  }) {
    const { data } = await apiClient.post<{
      access_token: string;
      token_type: string;
      user: User;
    }>("/auth/setup-commander", payload);
    return data;
  },
};

export const publicApi = {
  async submitContact(payload: {
    full_name: string;
    email: string;
    organization: string;
    mission_scope: string;
    message: string;
  }) {
    const { data } = await apiClient.post<{
      reference_id: string;
      persisted: boolean;
      email_delivery_configured: boolean;
      message: string;
    }>("/public/contact", payload);
    return data;
  },
};

export const dashboardApi = {
  async getSummary() {
    const { data } = await apiClient.get<DashboardSummary>("/dashboard/summary");
    return data;
  },
};

export const assetsApi = {
  async list(params?: { search?: string; asset_type?: string; status?: string }) {
    const { data } = await apiClient.get<Asset[]>("/assets", { params });
    return data;
  },
  async create(payload: AssetFormPayload) {
    const { data } = await apiClient.post<Asset>("/assets", payload);
    return data;
  },
  async update(id: number, payload: Partial<AssetFormPayload>) {
    const { data } = await apiClient.patch<Asset>(`/assets/${id}`, payload);
    return data;
  },
  async remove(id: number) {
    await apiClient.delete(`/assets/${id}`);
  },
};

export const faultsApi = {
  async list(params?: {
    search?: string;
    severity?: string;
    status?: string;
    asset_id?: number;
  }) {
    const { data } = await apiClient.get<Fault[]>("/faults", { params });
    return data;
  },
  async create(payload: FaultCreatePayload) {
    const { data } = await apiClient.post<Fault>("/faults", payload);
    return data;
  },
  async updateStatus(id: number, status: FaultStatus) {
    const { data } = await apiClient.patch<Fault>(`/faults/${id}`, { status });
    return data;
  },
};

export const syncApi = {
  async push(operations: SyncOperationPushPayload[]) {
    const { data } = await apiClient.post<SyncPushResponse>("/sync/push", {
      operations,
    });
    return data;
  },
  async pull(since: number, limit = 50) {
    const { data } = await apiClient.get<SyncPullResponse>("/sync/pull", {
      params: { since, limit },
    });
    return data;
  },
};

export const inventoryApi = {
  async list(params?: {
    search?: string;
    category?: string;
    stock_level?: string;
    spare_parts_only?: boolean;
  }) {
    const { data } = await apiClient.get<InventoryItem[]>("/inventory", {
      params,
    });
    return data;
  },
  async create(payload: InventoryFormPayload) {
    const { data } = await apiClient.post<InventoryItem>("/inventory", payload);
    return data;
  },
  async update(id: number, payload: Partial<InventoryFormPayload>) {
    const { data } = await apiClient.patch<InventoryItem>(
      `/inventory/${id}`,
      payload
    );
    return data;
  },
  async adjust(id: number, quantity_delta: number, notes: string) {
    const { data } = await apiClient.post<InventoryItem>(
      `/inventory/${id}/adjust`,
      { quantity_delta, notes }
    );
    return data;
  },
  async partAction(
    id: number,
    action: "reserve" | "issue" | "return",
    quantity: number,
    notes: string,
    maintenance_id?: number
  ) {
    const { data } = await apiClient.post<InventoryItem>(
      `/inventory/${id}/${action}`,
      { quantity, notes, maintenance_id }
    );
    return data;
  },
  async movements(item_id?: number) {
    const { data } = await apiClient.get<StockMovement[]>(
      "/inventory/movements",
      { params: item_id ? { item_id } : undefined }
    );
    return data;
  },
};

export const maintenanceApi = {
  async list(params?: { status?: string; asset_id?: number }) {
    const { data } = await apiClient.get<MaintenanceRecord[]>("/maintenance", {
      params,
    });
    return data;
  },
  async create(payload: {
    asset_id: number;
    fault_id?: number | null;
    title: string;
    notes: string;
  }) {
    const { data } = await apiClient.post<MaintenanceRecord>(
      "/maintenance",
      payload
    );
    return data;
  },
  async update(
    id: number,
    payload: { status: "authorized" | "in_progress" | "completed"; notes?: string }
  ) {
    const { data } = await apiClient.patch<MaintenanceRecord>(
      `/maintenance/${id}`,
      payload
    );
    return data;
  },
};

export interface AuditLogEntry {
  id: number;
  action: string;
  entity_type: string;
  entity_id: string;
  actor_id: number | null;
  actor_name: string;
  details: Record<string, unknown>;
  prev_hash: string;
  entry_hash: string;
  created_at: string | null;
}

export const enterpriseApi = {
  async verifyAudit() {
    const { data } = await apiClient.get<AuditVerifyResult>("/audit/verify");
    return data;
  },
  async listAuditLogs(limit = 25, offset = 0) {
    const { data } = await apiClient.get<AuditLogEntry[]>("/audit/logs", {
      params: { limit, offset },
    });
    return data;
  },
  async getSparePartsRadar() {
    const { data } = await apiClient.get<SparePartsRadarData>("/inventory/radar");
    return data;
  },
  async getQrToken(assetId: number) {
    const { data } = await apiClient.get<QrTokenResponse>(
      `/assets/${assetId}/qr-token`
    );
    return data;
  },
  async uploadFaultPhoto(faultId: number, file: Blob, filename: string) {
    const form = new FormData();
    form.append("file", file, filename);
    const { data } = await apiClient.post(`/faults/${faultId}/photos`, form);
    return data;
  },
  async listVisibilityGrants() {
    const { data } = await apiClient.get<VisibilityGrant[]>("/privacy/grants");
    return data;
  },
  async createVisibilityGrant(payload: {
    unit_name: string;
    grant_type: "sos" | "exercise";
    reason: string;
    duration_minutes: number;
  }) {
    const { data } = await apiClient.post<VisibilityGrant>(
      "/privacy/grants",
      payload
    );
    return data;
  },
  async revokeVisibilityGrant(grantId: number) {
    await apiClient.post(`/privacy/grants/${grantId}/revoke`);
  },
};

export const gisApi = {
  async getStatus() {
    const { data } = await apiClient.get<GISAdapterStatus>("/gis/status");
    return data;
  },
  async listAois() {
    const { data } = await apiClient.get<GeoAOI[]>("/gis/aois");
    return data;
  },
  async createAoi(payload: {
    name: string;
    aoi_type: "polygon" | "sector" | "zone";
    unit_name: string;
    geometry: Record<string, unknown>;
    notes?: string;
  }) {
    const { data } = await apiClient.post<GeoAOI>("/gis/aois", payload);
    return data;
  },
  async deleteAoi(aoiId: number) {
    await apiClient.delete(`/gis/aois/${aoiId}`);
  },
  async analyzeAoi(aoiId: number) {
    const { data } = await apiClient.post<GeoAOIAnalysis>(
      `/gis/aois/${aoiId}/analyze`
    );
    return data;
  },
};

export interface ReportSummaryResponse {
  generated_at: string;
  generated_by: string;
  role: string;
  filters: { date_from?: string | null; date_to?: string | null; unit_name?: string | null };
  readiness: {
    readiness_score: number;
    readiness_status: "GREEN" | "YELLOW" | "RED";
    total_assets: number;
    operational_assets: number;
    open_critical_faults: number;
    low_stock_parts: number;
    out_of_stock_parts: number;
    maintenance_backlog: number;
  };
  assets: { total: number; operational: number; faulty: number; maintenance: number };
  faults: {
    total: number;
    open: number;
    in_progress: number;
    resolved: number;
    by_severity: { low: number; medium: number; high: number; critical: number };
  };
  maintenance: { total: number; scheduled: number; in_progress: number; completed: number };
  inventory: {
    total_items: number;
    total_quantity: number;
    low_stock_count: number;
    out_of_stock_count: number;
  };
  audit: {
    valid?: boolean;
    total_entries?: number;
    latest_hash?: string;
    restricted?: boolean;
    detail?: string;
  };
}

export const reportsApi = {
  async getSummary(params?: {
    date_from?: string;
    date_to?: string;
    unit_name?: string;
  }) {
    const { data } = await apiClient.get<ReportSummaryResponse>("/reports/summary", {
      params,
    });
    return data;
  },
  async downloadExport(
    endpoint:
      | "/reports/export/assets.csv"
      | "/reports/export/faults.csv"
      | "/reports/export/inventory.csv"
      | "/reports/export/maintenance.csv"
      | "/reports/export/audit.csv"
      | "/reports/export/readiness.pdf",
    filename: string,
    params?: Record<string, string | boolean | undefined>
  ) {
    const response = await apiClient.get(endpoint, {
      params,
      responseType: "blob",
    });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};

export interface RiskReason {
  feature: string;
  label: string;
  value: number;
  impact: number;
}

export interface AssetRiskResult {
  asset_id: number;
  asset_code: string;
  asset_name: string;
  asset_type: string;
  status: string;
  risk_probability: number;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  estimated_days_to_failure: number;
  top_reasons: RiskReason[];
  is_synthetic_demo: boolean;
  demo_notice: string;
}

export interface ResourcePlanResult {
  id: number;
  title: string;
  duration_days: number;
  requirements: Record<string, number>;
  readiness_score: number;
  verdict: "GO" | "CAUTION" | "NO-GO";
  total_requested: number;
  total_fulfilled: number;
  selected_assets: Array<{
    asset_id: number;
    code: string;
    name: string;
    asset_type: string;
    unit_name: string;
    risk_probability: number;
    risk_level: "LOW" | "MEDIUM" | "HIGH";
  }>;
  risky_assets: Array<{ asset_id: number; code: string; risk_level: string }>;
  parts_summary: { out_of_stock_count: number; low_stock_count: number };
  recommended_actions: string[];
  is_advisory_only: boolean;
  is_synthetic_demo: boolean;
  created_at?: string | null;
}

export interface InventoryForecastItem {
  inventory_item_id: number;
  item_code: string;
  name: string;
  category: string;
  compatible_asset_types: string;
  quantity_available: number;
  minimum_stock_level: number;
  expected_30d_demand: number;
  shortfall: number;
  recommended_reorder_qty: number;
  alert_level: "CRITICAL" | "LOW" | "OK";
}

export interface InventoryForecastResponse {
  horizon_days: number;
  total_items: number;
  shortfall_items_count: number;
  alert_count: number;
  alerts: InventoryForecastItem[];
  items: InventoryForecastItem[];
  is_synthetic_demo: boolean;
}

export const intelligenceApi = {
  async getAssetRisk(assetId: number) {
    const { data } = await apiClient.get<AssetRiskResult>(`/assets/${assetId}/risk`);
    return data;
  },
  async getTopRiskyAssets(limit = 5) {
    const { data } = await apiClient.get<AssetRiskResult[]>("/assets/risk/top", {
      params: { limit },
    });
    return data;
  },
  async createReadinessPlan(payload: {
    title: string;
    requirements: Record<string, number>;
    duration_days: number;
  }) {
    const { data } = await apiClient.post<ResourcePlanResult>("/readiness/plan", payload);
    return data;
  },
  async listReadinessPlans(limit = 10) {
    const { data } = await apiClient.get<ResourcePlanResult[]>("/readiness/plans", {
      params: { limit },
    });
    return data;
  },
  async getInventoryForecast() {
    const { data } = await apiClient.get<InventoryForecastResponse>("/inventory/forecast");
    return data;
  },
  async queryAssistant(question: string) {
    const { data } = await apiClient.post<{
      supported: boolean;
      answer: string;
      citations: Array<{ source: string; title: string; excerpt: string; score: number }>;
      mode: string;
      is_synthetic_demo: boolean;
    }>("/assistant/query", { question });
    return data;
  },
  async suggestFaultFromPhoto(file: Blob, filename: string) {
    const form = new FormData();
    form.append("file", file, filename);
    const { data } = await apiClient.post<{
      suggested_title: string;
      suggested_severity: "low" | "medium" | "high" | "critical";
      suggested_description: string;
      requires_technician_approval: boolean;
      auto_submitted: boolean;
      is_synthetic_demo: boolean;
    }>("/faults/suggest-from-photo", form);
    return data;
  },
  async getTelemetryAnomalies() {
    const { data } = await apiClient.get<{
      total_assets: number;
      anomaly_count: number;
      anomalies: Array<{
        asset_id: number;
        code: string;
        name: string;
        status: string;
        z_score: number;
        isolation_forest_flag: boolean;
        severity: string;
        reason: string;
      }>;
      is_synthetic_demo: boolean;
    }>("/telemetry/anomalies");
    return data;
  },
  async scanTelemetryAnomalies() {
    const { data } = await apiClient.post<{
      total_assets: number;
      anomaly_count: number;
      anomalies: Array<{
        asset_id: number;
        code: string;
        name: string;
        status: string;
        z_score: number;
        isolation_forest_flag: boolean;
        severity: string;
        reason: string;
      }>;
      is_synthetic_demo: boolean;
    }>("/telemetry/anomalies/scan");
    return data;
  },
  async simulateWhatIf(unavailable_asset_ids: number[]) {
    const { data } = await apiClient.post<{
      before: {
        operational_assets: number;
        readiness_percentage: number;
        readiness_score: number;
        readiness_status: string;
      };
      after: {
        operational_assets: number;
        readiness_percentage: number;
        readiness_score: number;
        readiness_status: string;
      };
      delta_score: number;
      affected_assets: Array<{ id: number; code: string; name: string; current_status: string }>;
      mutated_database: boolean;
      is_synthetic_demo: boolean;
    }>("/readiness/simulate", { unavailable_asset_ids });
    return data;
  },
  async getSecurityOverview() {
    const { data } = await apiClient.get<{
      audit_chain: { valid: boolean; total_entries: number; latest_hash: string };
      totp_enabled: boolean;
      login_rate_limit_per_min: number;
      privacy_strict_unit_scope: boolean;
      security_headers: string[];
      login_events: Array<{
        id: number;
        username: string;
        outcome: string;
        ip_address: string;
        detail: string;
        created_at: string | null;
      }>;
    }>("/security/overview");
    return data;
  },
  async setupTotp() {
    const { data } = await apiClient.post<{
      secret: string;
      otpauth_uri: string;
      totp_enabled: boolean;
    }>("/security/totp/setup");
    return data;
  },
  async enableTotp(code: string) {
    const { data } = await apiClient.post<{ totp_enabled: boolean }>("/security/totp/enable", {
      code,
    });
    return data;
  },
  async disableTotp() {
    const { data } = await apiClient.post<{ totp_enabled: boolean }>("/security/totp/disable");
    return data;
  },
};
