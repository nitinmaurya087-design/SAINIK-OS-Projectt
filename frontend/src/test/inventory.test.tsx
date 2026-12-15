import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { InventoryPage } from "../pages/InventoryPage";
import { MaintenancePage } from "../pages/MaintenancePage";
import * as AuthContextModule from "../context/AuthContext";
import * as NotificationContextModule from "../context/NotificationContext";
import {
  assetsApi,
  faultsApi,
  inventoryApi,
  maintenanceApi,
} from "../api/client";
import type { Asset, InventoryItem, MaintenanceRecord, User } from "../types";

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

const SAMPLE_ITEMS: InventoryItem[] = [
  {
    id: 1,
    item_code: "SP-HYD-02",
    name: "Stabilizer Hydraulic Seal Kit",
    category: "Hydraulics",
    is_spare_part: true,
    compatible_asset_types: "Artillery Tractor",
    description: "Manifold seal kit",
    unit: "kits",
    quantity_available: 2,
    minimum_stock_level: 4,
    reserved_quantity: 0,
    location: "Depot Bravo",
    condition: "serviceable",
    created_at: "2026-12-10T06:00:00Z",
    updated_at: "2026-12-15T06:00:00Z",
  },
];

const SAMPLE_ASSETS: Asset[] = [
  {
    id: 1,
    code: "SNK-01",
    name: "Vajra APC-01",
    asset_type: "Armored Carrier",
    status: "faulty",
    unit_name: "Alpha Squadron",
    latitude: 26.91,
    longitude: 70.91,
    heading: 0,
    speed_kmh: 0,
    version: 2,
    last_updated: "2026-12-15T06:00:00Z",
    created_at: "2026-12-10T06:00:00Z",
  },
];

const SAMPLE_MAINT: MaintenanceRecord[] = [
  {
    id: 1,
    asset_id: 1,
    asset_code: "SNK-01",
    asset_name: "Vajra APC-01",
    fault_id: 5,
    title: "Replace Hydraulic Seal",
    notes: "Authorized repair",
    status: "authorized",
    authorized_by_id: 1,
    authorized_by_name: "Col. Vikram Rathore",
    created_at: "2026-12-15T06:00:00Z",
    updated_at: "2026-12-15T06:00:00Z",
    completed_at: null,
  },
];

describe("Inventory & Maintenance UI", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(NotificationContextModule, "useNotifications").mockReturnValue({
      toasts: [],
      unreadCount: 0,
      recentFaults: [],
      online: true,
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
      pushToast: vi.fn(),
      dismissToast: vi.fn(),
      markAllRead: vi.fn(),
      markFaultSeen: vi.fn(),
      refreshFaultFeed: vi.fn(),
      refreshSyncStats: vi.fn(),
      triggerManualSync: vi.fn(),
    });
  });

  it("shows low-stock warning and enforces commander-only actions on InventoryPage", async () => {
    vi.spyOn(inventoryApi, "list").mockResolvedValue(SAMPLE_ITEMS);
    vi.spyOn(inventoryApi, "movements").mockResolvedValue([]);

    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: TECHNICIAN,
      token: "tok",
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });

    const { rerender } = render(
      <MemoryRouter>
        <InventoryPage />
      </MemoryRouter>
    );

    expect(await screen.findByText("Stabilizer Hydraulic Seal Kit")).toBeInTheDocument();
    expect(screen.getAllByText("Low Stock").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole("button", { name: /add item/i })).not.toBeInTheDocument();

    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: COMMANDER,
      token: "tok",
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });

    rerender(
      <MemoryRouter>
        <InventoryPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole("button", { name: /add item/i })).toBeInTheDocument();
  });

  it("allows commander to complete maintenance on MaintenancePage", async () => {
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: COMMANDER,
      token: "tok",
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });
    vi.spyOn(maintenanceApi, "list").mockResolvedValue(SAMPLE_MAINT);
    vi.spyOn(assetsApi, "list").mockResolvedValue(SAMPLE_ASSETS);
    vi.spyOn(faultsApi, "list").mockResolvedValue([]);
    const updateSpy = vi
      .spyOn(maintenanceApi, "update")
      .mockResolvedValue({ ...SAMPLE_MAINT[0], status: "completed" });

    render(
      <MemoryRouter>
        <MaintenancePage />
      </MemoryRouter>
    );

    const btn = await screen.findByRole("button", { name: /complete/i });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(1, { status: "completed" });
    });
  });
});
