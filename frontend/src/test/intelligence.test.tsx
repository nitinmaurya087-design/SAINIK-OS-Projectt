import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReadinessPlannerPage } from "../pages/ReadinessPlannerPage";
import { intelligenceApi } from "../api/client";

const mockUser = vi.hoisted(() => ({
  current: {
    id: 1,
    username: "commander",
    email: "commander@sainikos.local",
    full_name: "Col. Vikram Rathore",
    role: "commander" as "commander" | "technician",
    unit_name: "HQ Command",
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
  },
}));

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: mockUser.current }),
}));

vi.mock("../context/NotificationContext", () => ({
  useNotifications: () => ({ pushToast: vi.fn() }),
}));

vi.mock("../api/client", async () => {
  const actual = await vi.importActual<typeof import("../api/client")>("../api/client");
  return {
    ...actual,
    intelligenceApi: {
      createReadinessPlan: vi.fn(),
      listReadinessPlans: vi.fn(),
      getInventoryForecast: vi.fn(),
      getAssetRisk: vi.fn(),
      getTopRiskyAssets: vi.fn(),
    },
  };
});

describe("Intelligence Steps 1-5 UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(intelligenceApi.listReadinessPlans).mockResolvedValue([]);
    vi.mocked(intelligenceApi.createReadinessPlan).mockResolvedValue({
      id: 1,
      title: "7-Day Sector Readiness Advisory",
      duration_days: 7,
      requirements: { "Armored Carrier": 2 },
      readiness_score: 0.88,
      verdict: "GO",
      total_requested: 2,
      total_fulfilled: 2,
      selected_assets: [
        {
          asset_id: 1,
          code: "SNK-01",
          name: "Vajra APC-01",
          asset_type: "Armored Carrier",
          unit_name: "Alpha Squadron",
          risk_probability: 0.12,
          risk_level: "LOW",
        },
      ],
      risky_assets: [],
      parts_summary: { out_of_stock_count: 0, low_stock_count: 1 },
      recommended_actions: ["All requested asset classes meet advisory thresholds."],
      is_advisory_only: true,
      is_synthetic_demo: true,
    });
  });

  it("evaluates advisory readiness plan for commander and renders GO verdict", async () => {
    mockUser.current.role = "commander";
    render(
      <MemoryRouter>
        <ReadinessPlannerPage />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /evaluate advisory readiness/i }));

    await waitFor(() => {
      expect(screen.getByText("GO")).toBeInTheDocument();
    });
    expect(screen.getByText("SNK-01")).toBeInTheDocument();
  });

  it("blocks technician from ReadinessPlannerPage", () => {
    mockUser.current.role = "technician";
    render(
      <MemoryRouter>
        <ReadinessPlannerPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/commander authorization required/i)).toBeInTheDocument();
  });
});

import { AssistantPage } from "../pages/AssistantPage";
import { SecurityPage } from "../pages/SecurityPage";
import { assetsApi } from "../api/client";

vi.mock("../api/client", async () => {
  const actual = await vi.importActual<typeof import("../api/client")>("../api/client");
  return {
    ...actual,
    assetsApi: {
      list: vi.fn().mockResolvedValue([
        {
          id: 1,
          code: "SNK-01",
          name: "Vajra APC-01",
          asset_type: "Armored Carrier",
          status: "operational",
          unit_name: "Alpha Squadron",
          latitude: 26.9,
          longitude: 70.9,
          heading: 0,
          speed_kmh: 35,
          version: 1,
          last_updated: "2026-12-15T12:00:00Z",
          created_at: "2026-12-15T12:00:00Z",
        },
      ]),
    },
    intelligenceApi: {
      createReadinessPlan: vi.fn(),
      listReadinessPlans: vi.fn(),
      getInventoryForecast: vi.fn(),
      getAssetRisk: vi.fn(),
      getTopRiskyAssets: vi.fn(),
      queryAssistant: vi.fn().mockResolvedValue({
        supported: true,
        answer: "Inspect radiator hose clamps.",
        citations: [{ source: "vajra_apc_manual.md", title: "Cooling", excerpt: "...", score: 0.5 }],
        mode: "local_tfidf_rag",
        is_synthetic_demo: true,
      }),
      simulateWhatIf: vi.fn().mockResolvedValue({
        before: { operational_assets: 14, readiness_percentage: 70, readiness_score: 64, readiness_status: "YELLOW" },
        after: { operational_assets: 13, readiness_percentage: 65, readiness_score: 59, readiness_status: "RED" },
        delta_score: -5,
        affected_assets: [{ id: 1, code: "SNK-01", name: "Vajra APC-01", current_status: "operational" }],
        mutated_database: false,
        is_synthetic_demo: true,
      }),
      getSecurityOverview: vi.fn().mockResolvedValue({
        audit_chain: { valid: true, total_entries: 4, latest_hash: "abc" },
        totp_enabled: false,
        login_rate_limit_per_min: 30,
        privacy_strict_unit_scope: false,
        security_headers: ["X-Frame-Options: DENY"],
        login_events: [{ id: 1, username: "commander", outcome: "success", ip_address: "127.0.0.1", detail: "OK", created_at: "2026-12-15T12:00:00Z" }],
      }),
      getTelemetryAnomalies: vi.fn().mockResolvedValue({
        total_assets: 20,
        anomaly_count: 1,
        anomalies: [{ asset_id: 4, code: "SNK-04", name: "Garuda UAV-02", status: "faulty", z_score: 2.3, isolation_forest_flag: true, severity: "HIGH", reason: "Outlier" }],
        is_synthetic_demo: true,
      }),
    },
  };
});

describe("Steps 6-10 Assistant, What-If & Security UI", () => {
  it("queries local RAG assistant and runs read-only what-if simulation", async () => {
    void assetsApi;
    mockUser.current.role = "commander";
    render(
      <MemoryRouter>
        <AssistantPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/maintenance question/i), {
      target: { value: "Engine garam hona" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^ask$/i }));

    await waitFor(() => {
      expect(screen.getByText(/inspect radiator hose clamps/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /simulate/i }));
    await waitFor(() => {
      expect(screen.getByText("-5")).toBeInTheDocument();
    });
  });

  it("renders SecurityPage for commander and blocks technician", async () => {
    mockUser.current.role = "commander";
    const { rerender } = render(
      <MemoryRouter>
        <SecurityPage />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText(/verified · 4 entries/i)).toBeInTheDocument();
    });
    expect(screen.getByText("SNK-04")).toBeInTheDocument();

    mockUser.current.role = "technician";
    rerender(
      <MemoryRouter>
        <SecurityPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/commander authorization required/i)).toBeInTheDocument();
  });
});
