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
