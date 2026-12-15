import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LoginPage } from "../pages/LoginPage";
import { DashboardPage } from "../pages/DashboardPage";
import { AssetsPage } from "../pages/AssetsPage";
import { FieldReportPage } from "../pages/FieldReportPage";
import { FaultsPage } from "../pages/FaultsPage";
import { ProtectedRoute } from "../components/ProtectedRoute";
import * as AuthContextModule from "../context/AuthContext";
import * as NotificationContextModule from "../context/NotificationContext";
import { assetsApi, dashboardApi, faultsApi } from "../api/client";
import { db } from "../db/database";
import type { Asset, DashboardSummary, Fault, User } from "../types";

const COMMANDER: User = {
  id: 1,
  username: "commander",
  email: "commander@sainikos.local",
  full_name: "Col. Vikram Rathore",
  role: "commander",
  is_active: true,
};

const TECHNICIAN: User = {
  id: 2,
  username: "technician",
  email: "tech1@sainikos.local",
  full_name: "Sgt. Arjun Verma",
  role: "technician",
  is_active: true,
};

const SAMPLE_ASSETS: Asset[] = [
  {
    id: 1,
    code: "SNK-01",
    name: "Vajra APC-01",
    asset_type: "Armored Carrier",
    status: "operational",
    unit_name: "Alpha Squadron",
    latitude: 26.9124,
    longitude: 70.9083,
    heading: 45,
    speed_kmh: 38,
    last_updated: "2026-12-15T06:00:00Z",
    created_at: "2026-12-10T06:00:00Z",
  },
];

const SAMPLE_FAULTS: Fault[] = [
  {
    id: 10,
    asset_id: 1,
    asset_code: "SNK-01",
    asset_name: "Vajra APC-01",
    title: "Coolant Sensor Drift",
    description: "Intermittent high reading on auxiliary manifold.",
    severity: "high",
    status: "open",
    reported_by_id: 2,
    reported_by_name: "Sgt. Arjun Verma",
    created_at: "2026-12-15T06:10:00Z",
    updated_at: "2026-12-15T06:10:00Z",
  },
];

const mockPushToast = vi.fn();
const mockRefreshFaultFeed = vi.fn();
const mockMarkFaultSeen = vi.fn();
const mockRefreshSyncStats = vi.fn();
const mockTriggerManualSync = vi.fn();

function mockNotifications(online = true) {
  mockRefreshFaultFeed.mockResolvedValue(undefined);
  mockRefreshSyncStats.mockResolvedValue(undefined);
  mockTriggerManualSync.mockResolvedValue({
    skipped: false,
    accepted: 1,
    duplicates: 0,
    conflicts: 0,
    failed: 0,
    retried: 0,
    pulled: 0,
    syncedServerIds: [10],
  });
  vi.spyOn(NotificationContextModule, "useNotifications").mockReturnValue({
    toasts: [],
    unreadCount: 0,
    recentFaults: [],
    online,
    syncStats: {
      pending: 0,
      syncing: 0,
      synced: 0,
      failed: 0,
      conflict: 0,
      lastSuccessAt: null,
      pullCursor: 0,
    },
    isSyncing: false,
    pushToast: mockPushToast,
    dismissToast: vi.fn(),
    markAllRead: vi.fn(),
    markFaultSeen: mockMarkFaultSeen,
    refreshFaultFeed: mockRefreshFaultFeed,
    refreshSyncStats: mockRefreshSyncStats,
    triggerManualSync: mockTriggerManualSync,
  });
}

describe("SAINIK OS Frontend", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: true,
    });
    await db.faults.clear();
    await db.outbox.clear();
    await db.syncMeta.clear();
    mockPushToast.mockClear();
    mockRefreshFaultFeed.mockClear();
    mockMarkFaultSeen.mockClear();
    mockRefreshSyncStats.mockClear();
    mockTriggerManualSync.mockClear();
    mockNotifications();
  });

  it("redirects unauthenticated user to /login via ProtectedRoute", () => {
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: null,
      token: null,
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<div>Secret Dashboard</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText("Login Screen")).toBeInTheDocument();
    expect(screen.queryByText("Secret Dashboard")).not.toBeInTheDocument();
  });

  it("shows error alert on invalid login", async () => {
    const loginMock = vi.fn().mockRejectedValue(new Error("Invalid credentials"));
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: null,
      token: null,
      loading: false,
      login: loginMock,
      logout: vi.fn(),
    });

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/username or email/i), {
      target: { value: "baduser" },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "wrongpass" },
    });
    fireEvent.click(screen.getByRole("button", { name: /sign in to command/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid credentials");
  });

  it("renders Commander Dashboard KPIs from API", async () => {
    const summary: DashboardSummary = {
      total_assets: 20,
      operational_assets: 14,
      faulty_assets: 3,
      maintenance_assets: 3,
      open_faults: 3,
      readiness_percentage: 70,
      status_breakdown: [
        { status: "operational", count: 14 },
        { status: "faulty", count: 3 },
        { status: "maintenance", count: 3 },
      ],
      recent_faults: SAMPLE_FAULTS,
      recent_positions: SAMPLE_ASSETS,
    };
    vi.spyOn(dashboardApi, "getSummary").mockResolvedValue(summary);

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    expect(await screen.findByText("20")).toBeInTheDocument();
    expect(screen.getByText("70%")).toBeInTheDocument();
    expect(screen.getByText("Coolant Sensor Drift")).toBeInTheDocument();
  });

  it("enforces commander vs technician permissions on AssetsPage", async () => {
    vi.spyOn(assetsApi, "list").mockResolvedValue(SAMPLE_ASSETS);

    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: TECHNICIAN,
      token: "tok",
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });

    const { rerender } = render(
      <MemoryRouter>
        <AssetsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText("Vajra APC-01")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add asset/i })).not.toBeInTheDocument();
    expect(screen.getByText(/read-only access/i)).toBeInTheDocument();

    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: COMMANDER,
      token: "tok",
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });

    rerender(
      <MemoryRouter>
        <AssetsPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole("button", { name: /add asset/i })).toBeInTheDocument();
  });

  it("submits technician field fault report via local outbox and sync", async () => {
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: TECHNICIAN,
      token: "tok",
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(assetsApi, "list").mockResolvedValue(SAMPLE_ASSETS);

    render(
      <MemoryRouter>
        <FieldReportPage />
      </MemoryRouter>
    );

    await screen.findByRole("option", { name: /SNK-01/i });
    fireEvent.change(screen.getByLabelText(/fault title/i), {
      target: { value: "Coolant Sensor Drift" },
    });
    fireEvent.change(screen.getByLabelText(/diagnostic description/i), {
      target: { value: "Intermittent high reading on auxiliary manifold." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /submit & sync fault report/i })
    );

    await waitFor(() => {
      expect(mockTriggerManualSync).toHaveBeenCalled();
    });

    expect(await screen.findByRole("status")).toHaveTextContent(
      /report synchronized to command operations/i
    );
    expect(mockMarkFaultSeen).toHaveBeenCalledWith(10);
    expect(mockPushToast).toHaveBeenCalled();
  });

  it("allows commander to update fault status on FaultsPage", async () => {
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: COMMANDER,
      token: "tok",
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(faultsApi, "list").mockResolvedValue(SAMPLE_FAULTS);
    const updateSpy = vi
      .spyOn(faultsApi, "updateStatus")
      .mockResolvedValue({ ...SAMPLE_FAULTS[0], status: "resolved" });

    render(
      <MemoryRouter>
        <FaultsPage />
      </MemoryRouter>
    );

    const select = await screen.findByLabelText(/update status for fault 10/i);
    fireEvent.change(select, { target: { value: "resolved" } });

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(10, "resolved");
    });
  });
});
