import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { FieldReportPage } from "../pages/FieldReportPage";
import * as AuthContextModule from "../context/AuthContext";
import * as NotificationContextModule from "../context/NotificationContext";
import { assetsApi } from "../api/client";
import type { Asset } from "../types";

const ASSETS: Asset[] = [
  {
    id: 1,
    code: "SNK-01",
    name: "Vajra APC-01",
    asset_type: "Armored Carrier",
    status: "operational",
    unit_name: "Alpha Squadron",
    latitude: 26.91,
    longitude: 70.91,
    heading: 0,
    speed_kmh: 30,
    version: 1,
    last_updated: "2026-12-15T06:00:00Z",
    created_at: "2026-12-10T06:00:00Z",
  },
  {
    id: 4,
    code: "SNK-04",
    name: "Garuda UAV-02",
    asset_type: "Recon Drone",
    status: "faulty",
    unit_name: "Recon Wing",
    latitude: 26.9,
    longitude: 70.88,
    heading: 0,
    speed_kmh: 0,
    version: 1,
    last_updated: "2026-12-15T06:00:00Z",
    created_at: "2026-12-10T06:00:00Z",
  },
];

describe("FieldReportPage QR & Voice Fallbacks", () => {
  const pushToast = vi.fn();

  beforeEach(() => {
    vi.restoreAllMocks();
    pushToast.mockClear();
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: {
        id: 2,
        username: "technician",
        email: "tech1@sainikos.local",
        full_name: "Sgt. Arjun Verma",
        role: "technician",
        is_active: true,
      },
      token: "tok",
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
    });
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
      pushToast,
      dismissToast: vi.fn(),
      markAllRead: vi.fn(),
      markFaultSeen: vi.fn(),
      refreshFaultFeed: vi.fn(),
      refreshSyncStats: vi.fn().mockResolvedValue(undefined),
      triggerManualSync: vi.fn(),
    });
    vi.spyOn(assetsApi, "list").mockResolvedValue(ASSETS);
  });

  it("parses pasted QR JSON payload and handles invalid QR code gracefully", async () => {
    render(
      <MemoryRouter>
        <FieldReportPage />
      </MemoryRouter>
    );

    await screen.findByRole("option", { name: /SNK-04/i });
    const qrInput = screen.getByLabelText(/asset qr or code lookup/i);

    // Valid signed QR JSON selects SNK-04
    fireEvent.change(qrInput, {
      target: { value: '{"v":1,"id":4,"code":"SNK-04","sig":"abc123"}' },
    });
    fireEvent.click(screen.getByRole("button", { name: /^select$/i }));
    expect((screen.getByLabelText(/select asset/i) as HTMLSelectElement).value).toBe("4");

    // Invalid QR code shows warning toast without crashing
    fireEvent.change(qrInput, { target: { value: "SNK-INVALID-999" } });
    fireEvent.click(screen.getByRole("button", { name: /^select$/i }));
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Asset Not Found", variant: "warning" })
    );
  });

  it("handles unsupported camera and unsupported SpeechRecognition with fallbacks", async () => {
    render(
      <MemoryRouter>
        <FieldReportPage />
      </MemoryRouter>
    );

    await screen.findByRole("option", { name: /SNK-01/i });

    // Camera unavailable in jsdom -> opens scanner fallback message
    fireEvent.click(screen.getByRole("button", { name: /scan qr/i }));
    expect(await screen.findByText(/camera api unavailable/i)).toBeInTheDocument();

    // Voice unavailable in jsdom -> shows non-blocking fallback notice
    fireEvent.click(screen.getByRole("button", { name: /voice/i }));
    expect(await screen.findByText(/speech recognition unavailable/i)).toBeInTheDocument();
  });
});
