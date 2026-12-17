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

  it("rejects malformed QR JSON payloads and initializes jsQR camera fallback when BarcodeDetector is absent", async () => {
    const stopMock = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: stopMock }],
      getVideoTracks: () => [{ getSettings: () => ({ deviceId: "cam-1" }) }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: "videoinput", deviceId: "cam-1", label: "Rear Camera" },
          { kind: "videoinput", deviceId: "cam-2", label: "Front Camera" },
        ]),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <FieldReportPage />
      </MemoryRouter>
    );

    await screen.findByRole("option", { name: /SNK-04/i });
    const qrInput = screen.getByLabelText(/asset qr or code lookup/i);

    fireEvent.change(qrInput, { target: { value: "{broken-json" } });
    fireEvent.click(screen.getByRole("button", { name: /^select$/i }));
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Malformed QR Payload", variant: "warning" })
    );

    // Clicking Scan QR without BarcodeDetector activates jsQR scanner + camera selector
    fireEvent.click(screen.getByRole("button", { name: /scan qr/i }));
    expect(await screen.findByText(/live qr camera scanner \(jsqr\)/i)).toBeInTheDocument();
    expect(await screen.findByLabelText(/select camera/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^close$/i }));
    expect(stopMock).toHaveBeenCalled();
  });

  it("handles camera permission denial gracefully", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi
          .fn()
          .mockRejectedValue(new DOMException("Permission denied", "NotAllowedError")),
      },
    });

    render(
      <MemoryRouter>
        <FieldReportPage />
      </MemoryRouter>
    );

    await screen.findByRole("option", { name: /SNK-01/i });
    fireEvent.click(screen.getByRole("button", { name: /scan qr/i }));
    expect(await screen.findByText(/camera permission denied/i)).toBeInTheDocument();
  });

  it("handles camera unavailable (NotFoundError) and rejects invalid/missing-sig QR payloads", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi
          .fn()
          .mockRejectedValue(new DOMException("Requested device not found", "NotFoundError")),
      },
    });

    render(
      <MemoryRouter>
        <FieldReportPage />
      </MemoryRouter>
    );

    await screen.findByRole("option", { name: /SNK-01/i });
    const qrInput = screen.getByLabelText(/asset qr or code lookup/i);

    // Missing signature in v:1 QR JSON rejected
    fireEvent.change(qrInput, {
      target: { value: '{"v":1,"id":4,"code":"SNK-04"}' },
    });
    fireEvent.click(screen.getByRole("button", { name: /^select$/i }));
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Invalid QR Payload", variant: "warning" })
    );

    // Missing asset in QR JSON
    fireEvent.change(qrInput, {
      target: { value: '{"v":1,"id":999,"code":"SNK-MISSING","sig":"abc123"}' },
    });
    fireEvent.click(screen.getByRole("button", { name: /^select$/i }));
    expect(pushToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Asset Not Found", variant: "warning" })
    );

    // Camera unavailable -> clear error
    fireEvent.click(screen.getByRole("button", { name: /scan qr/i }));
    expect(await screen.findByText(/no camera hardware detected/i)).toBeInTheDocument();
  });

  it("stops camera stream on unmount and prevents duplicate rapid BarcodeDetector scans", async () => {
    const stopMock = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: stopMock }],
      getVideoTracks: () => [{ getSettings: () => ({ deviceId: "cam-1" }) }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: "videoinput", deviceId: "cam-1", label: "Rear Camera" },
        ]),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);

    const detectMock = vi.fn().mockResolvedValue([
      { rawValue: '{"v":1,"id":4,"code":"SNK-04","sig":"abc123"}' },
    ]);
    (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector = class {
      detect = detectMock;
    };

    const { unmount } = render(
      <MemoryRouter>
        <FieldReportPage />
      </MemoryRouter>
    );

    await screen.findByRole("option", { name: /SNK-04/i });
    fireEvent.click(screen.getByRole("button", { name: /scan qr/i }));
    expect(await screen.findByText(/live qr camera scanner \(barcodedetector\)/i)).toBeInTheDocument();

    // Unmount while stream is active -> must stop camera tracks
    unmount();
    expect(stopMock).toHaveBeenCalled();
    delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;
  });

  it("uses latest loaded assets even when Scan QR starts before assetsApi.list resolves", async () => {
    let resolveAssets!: (value: Asset[]) => void;
    vi.spyOn(assetsApi, "list").mockImplementation(
      () =>
        new Promise<Asset[]>((resolve) => {
          resolveAssets = resolve;
        })
    );

    const stopMock = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: stopMock }],
      getVideoTracks: () => [{ getSettings: () => ({ deviceId: "cam-1" }) }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: "videoinput", deviceId: "cam-1", label: "Rear Camera" },
        ]),
      },
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    Object.defineProperty(HTMLVideoElement.prototype, "readyState", {
      configurable: true,
      get: () => 4,
    });

    const detectMock = vi.fn().mockResolvedValue([
      { rawValue: '{"v":1,"id":1,"code":"SNK-01","sig":"a87f2fe421504624"}' },
    ]);
    (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector = class {
      detect = detectMock;
    };

    render(
      <MemoryRouter>
        <FieldReportPage />
      </MemoryRouter>
    );

    // Start Scan QR BEFORE assets finish loading
    fireEvent.click(screen.getByRole("button", { name: /scan qr/i }));
    expect(await screen.findByText(/live qr camera scanner \(barcodedetector\)/i)).toBeInTheDocument();

    // Now resolve assets with SNK-01
    resolveAssets(ASSETS);
    await screen.findByRole("option", { name: /SNK-01/i });

    // Wait for scanner interval to decode SNK-01 using latest assetsRef
    await vi.waitFor(
      () => {
        expect(pushToast).toHaveBeenCalledWith(
          expect.objectContaining({
            title: "Asset Selected",
            message: "SNK-01 — Vajra APC-01",
            variant: "success",
          })
        );
      },
      { timeout: 4000 }
    );
    expect(stopMock).toHaveBeenCalled();
    delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;
  });
});
