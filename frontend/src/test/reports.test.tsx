import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReportsPage } from "../pages/ReportsPage";
import { enterpriseApi, reportsApi } from "../api/client";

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
    reportsApi: {
      getSummary: vi.fn(),
      downloadExport: vi.fn(),
    },
    enterpriseApi: {
      listAuditLogs: vi.fn(),
    },
  };
});

describe("ReportsPage RBAC & Exports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reportsApi.getSummary).mockResolvedValue({
      generated_at: "2026-12-15T12:00:00Z",
      generated_by: "Col. Vikram Rathore",
      role: "commander",
      filters: {},
      readiness: {
        readiness_score: 76,
        readiness_status: "YELLOW",
        total_assets: 20,
        operational_assets: 14,
        open_critical_faults: 1,
        low_stock_parts: 2,
        out_of_stock_parts: 1,
        maintenance_backlog: 1,
      },
      assets: { total: 20, operational: 14, faulty: 3, maintenance: 3 },
      faults: {
        total: 4,
        open: 2,
        in_progress: 1,
        resolved: 1,
        by_severity: { low: 1, medium: 1, high: 1, critical: 1 },
      },
      maintenance: { total: 1, scheduled: 0, in_progress: 1, completed: 0 },
      inventory: {
        total_items: 8,
        total_quantity: 50,
        low_stock_count: 2,
        out_of_stock_count: 1,
      },
      audit: { valid: true, total_entries: 1 },
    });
    vi.mocked(enterpriseApi.listAuditLogs).mockResolvedValue([
      {
        id: 1,
        action: "ASSET_CREATE",
        entity_type: "asset",
        entity_id: "1",
        actor_id: 1,
        actor_name: "Col. Vikram Rathore",
        details: {},
        prev_hash: "0".repeat(64),
        entry_hash: "a".repeat(64),
        created_at: "2026-12-15T12:00:00Z",
      },
    ]);
  });

  it("shows audit logs and audit CSV export for commander", async () => {
    mockUser.current.role = "commander";
    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/76\/100/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /audit hash chain \(csv\)/i })).toBeInTheDocument();
    expect(screen.getByText("ASSET_CREATE")).toBeInTheDocument();
  });

  it("hides restricted audit logs and audit CSV export for technician", async () => {
    mockUser.current.role = "technician";
    vi.mocked(reportsApi.getSummary).mockResolvedValueOnce({
      generated_at: "2026-12-15T12:00:00Z",
      generated_by: "Sgt. Arjun Verma",
      role: "technician",
      filters: {},
      readiness: {
        readiness_score: 76,
        readiness_status: "YELLOW",
        total_assets: 20,
        operational_assets: 14,
        open_critical_faults: 1,
        low_stock_parts: 2,
        out_of_stock_parts: 1,
        maintenance_backlog: 1,
      },
      assets: { total: 20, operational: 14, faulty: 3, maintenance: 3 },
      faults: {
        total: 4,
        open: 2,
        in_progress: 1,
        resolved: 1,
        by_severity: { low: 1, medium: 1, high: 1, critical: 1 },
      },
      maintenance: { total: 1, scheduled: 0, in_progress: 1, completed: 0 },
      inventory: {
        total_items: 8,
        total_quantity: 50,
        low_stock_count: 2,
        out_of_stock_count: 1,
      },
      audit: { restricted: true },
    });

    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/restricted to commander role/i)).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", { name: /audit hash chain \(csv\)/i })
    ).not.toBeInTheDocument();
  });
});
