import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ForceViewMapPage } from "../pages/ForceViewMapPage";
import * as AuthContextModule from "../context/AuthContext";
import * as NotificationContextModule from "../context/NotificationContext";
import { assetsApi, gisApi } from "../api/client";
import type { Asset, GeoAOI } from "../types";

vi.mock("maplibre-gl", () => ({
  default: {
    Map: vi.fn(() => ({
      addControl: vi.fn(),
      on: vi.fn(),
      remove: vi.fn(),
      isStyleLoaded: () => false,
      flyTo: vi.fn(),
      setStyle: vi.fn(),
    })),
    NavigationControl: vi.fn(),
    Popup: vi.fn(() => ({ setHTML: vi.fn().mockReturnThis() })),
    Marker: vi.fn(() => ({
      setLngLat: vi.fn().mockReturnThis(),
      setPopup: vi.fn().mockReturnThis(),
      addTo: vi.fn().mockReturnThis(),
      remove: vi.fn(),
    })),
  },
}));

vi.mock("terra-draw", () => ({
  TerraDraw: vi.fn(() => ({ start: vi.fn(), stop: vi.fn(), on: vi.fn(), setMode: vi.fn(), clear: vi.fn(), getSnapshot: () => [] })),
  TerraDrawPolygonMode: vi.fn(),
  TerraDrawRectangleMode: vi.fn(),
  TerraDrawSelectMode: vi.fn(),
}));

vi.mock("terra-draw-maplibre-gl-adapter", () => ({
  TerraDrawMapLibreGLAdapter: vi.fn(),
}));

const ASSETS: Asset[] = [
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
    version: 1,
    last_updated: "2026-12-15T06:00:00Z",
    created_at: "2026-12-10T06:00:00Z",
  },
];

const AOIS: GeoAOI[] = [
  {
    id: 1,
    name: "Sector-7 Alpha Patrol Box",
    aoi_type: "sector",
    unit_name: "Alpha Squadron",
    geometry: {
      type: "Polygon",
      coordinates: [[[70.895, 26.905], [70.935, 26.905], [70.935, 26.932], [70.895, 26.932], [70.895, 26.905]]],
    },
    area_sq_km: 11.8,
    center_lat: 26.9185,
    center_lon: 70.915,
    notes: "Demo AOI",
    created_by_name: "Col. Vikram Rathore",
    created_at: "2026-12-14T06:00:00Z",
  },
];

describe("ForceView GIS 2D/3D & AOI Integration", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(AuthContextModule, "useAuth").mockReturnValue({
      user: {
        id: 1,
        username: "commander",
        email: "commander@sainikos.local",
        full_name: "Col. Vikram Rathore",
        role: "commander",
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
      pushToast: vi.fn(),
      dismissToast: vi.fn(),
      markAllRead: vi.fn(),
      markFaultSeen: vi.fn(),
      refreshFaultFeed: vi.fn(),
      refreshSyncStats: vi.fn(),
      triggerManualSync: vi.fn(),
    });
    vi.spyOn(assetsApi, "list").mockResolvedValue(ASSETS);
    vi.spyOn(gisApi, "listAois").mockResolvedValue(AOIS);
  });

  it("renders AOI drawer, analyzes AOI, and switches between 2D, 3D Globe, and 3D Mesh", async () => {
    const analyzeSpy = vi.spyOn(gisApi, "analyzeAoi").mockResolvedValue({
      aoi_id: 1,
      name: "Sector-7 Alpha Patrol Box",
      area_sq_km: 11.8,
      assets_inside: 1,
      operational_inside: 1,
      faulty_inside: 0,
      asset_codes: ["SNK-01"],
      ml_worker: { enabled: false, status: "disabled_local_fallback" },
    });

    render(
      <MemoryRouter>
        <ForceViewMapPage />
      </MemoryRouter>
    );

    const aoiBtn = await screen.findByRole("button", { name: /aois \(1\)/i });
    fireEvent.click(aoiBtn);
    expect(await screen.findByText("Sector-7 Alpha Patrol Box")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /analyze aoi/i }));
    await waitFor(() => expect(analyzeSpy).toHaveBeenCalledWith(1));
    expect(await screen.findByText(/assets inside: 1/i)).toBeInTheDocument();

    // Switch to 3D Globe (CesiumJS) & 3D Mesh (Three.js) -> renders graceful WebGL fallback in jsdom
    fireEvent.click(screen.getByRole("button", { name: /3d globe/i }));
    expect(await screen.findByText(/cesiumjs 3d globe/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /3d mesh/i }));
    expect(await screen.findByText(/three\.js tactical/i)).toBeInTheDocument();
  });

  it("[SIMULATED] handles mocked geolocation success and permission/timeout failures without fake coordinates", async () => {
    const getCurrentPosition = vi
      .fn()
      // First call: simulated valid GPS fix
      .mockImplementationOnce((success: PositionCallback) => {
        success({
          coords: {
            latitude: 28.6139,
            longitude: 77.209,
            accuracy: 12,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
          },
          timestamp: Date.now(),
        } as GeolocationPosition);
      })
      // Second call: simulated permission denied (code 1)
      .mockImplementationOnce((_success: PositionCallback, error: PositionErrorCallback) => {
        error({
          code: 1,
          message: "User denied Geolocation",
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        } as GeolocationPositionError);
      })
      // Third call: simulated timeout (code 3)
      .mockImplementationOnce((_success: PositionCallback, error: PositionErrorCallback) => {
        error({
          code: 3,
          message: "Timeout",
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        } as GeolocationPositionError);
      })
      // Fourth call: simulated recovery (fresh coordinates, clears prior error)
      .mockImplementationOnce((success: PositionCallback) => {
        success({
          coords: {
            latitude: 26.9124,
            longitude: 70.9083,
            accuracy: 8,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
          },
          timestamp: Date.now(),
        } as GeolocationPosition);
      });

    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition },
    });

    render(
      <MemoryRouter>
        <ForceViewMapPage />
      </MemoryRouter>
    );

    const locateBtn = await screen.findByRole("button", { name: /^locate$/i });

    // 1. Success displays real returned coordinates & accuracy
    fireEvent.click(locateBtn);
    expect(await screen.findByText(/GPS Fix: 28\.61390, 77\.20900 \(±12m/i)).toBeInTheDocument();

    // Trigger permission denied without manual Clear -> stale GPS Fix must be cleared, no fake coordinates
    fireEvent.click(locateBtn);
    expect(await screen.findByText(/location permission denied/i)).toBeInTheDocument();
    expect(screen.queryByText(/GPS Fix:/i)).not.toBeInTheDocument();

    // Trigger timeout -> clear timeout message, no fake coordinates
    fireEvent.click(locateBtn);
    expect(await screen.findByText(/gps fix timed out/i)).toBeInTheDocument();
    expect(screen.queryByText(/GPS Fix:/i)).not.toBeInTheDocument();

    // 4. Recovery -> fresh GPS fix clears previous error
    fireEvent.click(locateBtn);
    expect(await screen.findByText(/GPS Fix: 26\.91240, 70\.90830 \(±8m/i)).toBeInTheDocument();
    expect(screen.queryByText(/gps fix timed out/i)).not.toBeInTheDocument();
  });
});
