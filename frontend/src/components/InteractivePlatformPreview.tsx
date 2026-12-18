import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Cpu,
  Globe,
  LayoutDashboard,
  ShieldCheck,
  WifiOff,
} from "lucide-react";

interface PreviewModule {
  id: string;
  code: string;
  tabLabel: string;
  title: string;
  availability: string;
  summary: string;
  primaryScreen: string;
  secondaryScreen: string;
  primaryAlt: string;
  secondaryAlt: string;
  routeTo: string;
  capabilities: string[];
  flowNodes: [string, string, string, string];
  icon: React.ReactNode;
}

const PREVIEW_MODULES: PreviewModule[] = [
  {
    id: "command",
    code: "01",
    tabLabel: "Command & Reports",
    title: "Commander Dashboard, Faults & Verified Exports",
    availability: "IMPLEMENTED · LIVE TELEMETRY",
    summary:
      "Monitor fleet readiness scores, asset status breakdowns, active maintenance work orders, spare-part shortages, and export PostgreSQL-computed CSV and PDF reports.",
    primaryScreen: "/media/screens/dashboard.jpg",
    secondaryScreen: "/media/screens/reports.jpg",
    primaryAlt: "SAINIK OS Commander Dashboard displaying fleet readiness KPIs and recent faults",
    secondaryAlt: "SAINIK OS Reports and Exports screen showing CSV, PDF, and audit chain status",
    routeTo: "/operations",
    capabilities: [
      "Commander Dashboard with real-time readiness score (GREEN / YELLOW / RED)",
      "Asset Management (CRUD, search, filters, versioned state, unit ownership)",
      "Fault Lifecycle & Commander-authorized Maintenance Ops",
      "5 CSV Exports (Assets, Faults, Inventory, Maintenance, Audit) + Readiness PDF",
    ],
    flowNodes: ["Assets & Faults", "Maintenance Ops", "Readiness Engine", "CSV / PDF Reports"],
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    id: "geospatial",
    code: "02",
    tabLabel: "Geospatial & 3D Twin",
    title: "MapLibre 2D, CesiumJS 3D Globe, Three.js Mesh & GPS",
    availability: "IMPLEMENTED · HYBRID / ONLINE TILES",
    summary:
      "Switch seamlessly between India-wide MapLibre GL 2D maps, CesiumJS 3D Globe, and offline-capable Three.js 3D Tactical Mesh, with TerraDraw AOI analysis and device GPS Locate.",
    primaryScreen: "/media/screens/map-india.jpg",
    secondaryScreen: "/media/screens/map-cesium.jpg",
    primaryAlt: "SAINIK OS ForceView 2D MapLibre tactical view across India",
    secondaryAlt: "SAINIK OS CesiumJS 3D Globe view with asset markers",
    routeTo: "/geospatial",
    capabilities: [
      "MapLibre 2D with OSM, Esri Satellite/Hybrid, OpenTopoMap & Terrarium 3D DEM",
      "CesiumJS 3D Globe & Three.js 3D Tactical Mesh (Three.js precached offline)",
      "TerraDraw Polygon/Rectangle AOI creation & spatial asset analysis",
      "HTTPS Browser Geolocation Locate control with accuracy & safe error handling",
    ],
    flowNodes: ["Asset Coordinates", "MapLibre / Cesium", "TerraDraw AOI", "Device GPS Fix"],
    icon: <Globe className="h-4 w-4" />,
  },
  {
    id: "offline",
    code: "03",
    tabLabel: "Offline Field & QR",
    title: "Atomic IndexedDB Outbox, QR Scanner & Idempotent Sync",
    availability: "IMPLEMENTED · FULLY OFFLINE-FIRST",
    summary:
      "Field technicians capture fault reports, scan signed asset QR codes via BarcodeDetector or jsQR, and queue photos offline in IndexedDB with automatic FIFO sync on reconnect.",
    primaryScreen: "/media/screens/field.jpg",
    secondaryScreen: "/media/screens/assets.jpg",
    primaryAlt: "SAINIK OS Field Operations offline fault reporting and QR scanner",
    secondaryAlt: "SAINIK OS Asset Management table with signed QR identity generation",
    routeTo: "/operations",
    capabilities: [
      "Signed QR payload generation (/assets) & optical camera scanning (/field)",
      "Dexie IndexedDB atomic fault + outbox + photoQueue persistence across reloads",
      "Automatic reconnect FIFO sync with UUID op_id duplicate prevention",
      "Workbox PWA app-shell precaching & conflict resolution controls",
    ],
    flowNodes: ["QR / Camera Scan", "IndexedDB Outbox", "Reconnect Sync", "Server op_id Dedup"],
    icon: <WifiOff className="h-4 w-4" />,
  },
  {
    id: "intelligence",
    code: "04",
    tabLabel: "AI & Security",
    title: "Local RAG Assistant, Anomaly Detection & Zero-Trust RBAC",
    availability: "IMPLEMENTED · VERIFIED SECURITY",
    summary:
      "Protect operational data with HS256 JWT startup validation, Commander vs Technician RBAC, unit-scoped inventory privacy, SHA-256 audit hash chains, and grounded manual RAG.",
    primaryScreen: "/media/screens/assistant.jpg",
    secondaryScreen: "/media/screens/security.jpg",
    primaryAlt: "SAINIK OS AI Maintenance Assistant and What-If Readiness Simulator",
    secondaryAlt: "SAINIK OS Security Diagnostics, TOTP MFA, and Audit Hash Chain view",
    routeTo: "/security-overview",
    capabilities: [
      "Strict production JWT validation, TOTP MFA & Commander/Technician RBAC",
      "Unit-scoped Asset & Inventory privacy (PRIVACY_STRICT_UNIT_SCOPE)",
      "SHA-256 tamper-evident Audit Chain & IsolationForest anomaly detection",
      "Grounded TF-IDF Manual RAG Assistant, What-If Simulator & Readiness Planner",
    ],
    flowNodes: ["JWT + TOTP MFA", "Unit-Scope RBAC", "SHA-256 Audit", "RAG & Risk Engine"],
    icon: <ShieldCheck className="h-4 w-4" />,
  },
];

export const InteractivePlatformPreview: React.FC = () => {
  const [activeId, setActiveId] = useState<string>("command");
  const active = PREVIEW_MODULES.find((m) => m.id === activeId) ?? PREVIEW_MODULES[0];

  return (
    <div className="border border-[#232B26] bg-[#0B0E0C]">
      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label="SAINIK OS Interactive Module Demonstrations"
        className="grid grid-cols-2 border-b border-[#232B26] lg:grid-cols-4"
      >
        {PREVIEW_MODULES.map((mod) => {
          const isSelected = mod.id === active.id;
          return (
            <button
              key={mod.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveId(mod.id)}
              className={`flex items-center gap-3 border-b-2 px-5 py-4 text-left transition lg:border-b-2 ${
                isSelected
                  ? "border-[#79845A] bg-[#131815] text-[#E7EBDD]"
                  : "border-transparent bg-[#0B0E0C] text-[#A7B09F] hover:bg-[#101412] hover:text-[#E7EBDD]"
              }`}
            >
              <span className="text-[#79845A]">{mod.icon}</span>
              <div>
                <p className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-[#79845A]">
                  MODULE {mod.code}
                </p>
                <p className="font-display text-xs font-semibold sm:text-sm">{mod.tabLabel}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Panel */}
      <div className="grid grid-cols-1 gap-8 p-6 sm:p-10 lg:grid-cols-12">
        <div className="flex flex-col justify-between space-y-6 lg:col-span-5">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 border border-[#344238] bg-[#131815] px-2.5 py-1 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#D6BA82]">
              <Cpu className="h-3 w-3" />
              {active.availability}
            </div>
            <h3 className="font-display text-2xl font-bold text-[#E7EBDD] sm:text-3xl">
              {active.title}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-[#A7B09F]">{active.summary}</p>
          </div>

          <ul className="space-y-2.5 border-t border-[#232B26] pt-5 text-xs text-[#C4CCC0]">
            {active.capabilities.map((cap) => (
              <li key={cap} className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-[#79845A]" />
                <span>{cap}</span>
              </li>
            ))}
          </ul>

          {/* Animated Architecture Data Path */}
          <div className="border border-[#232B26] bg-[#080A09] p-4">
            <p className="font-mono-tech mb-3 text-[10px] uppercase tracking-[0.2em] text-[#79845A]">
              LIVE ARCHITECTURE DATA PATH
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {active.flowNodes.map((node, idx) => (
                <div
                  key={node}
                  className="relative border border-[#2B352E] bg-[#101412] px-2.5 py-2 text-center"
                >
                  <span className="font-mono-tech block text-[9px] text-[#79845A]">
                    0{idx + 1}
                  </span>
                  <span className="mt-0.5 block text-[11px] font-medium text-[#E7EBDD]">
                    {node}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <Link
              to={active.routeTo}
              className="inline-flex items-center gap-2 border border-[#79845A] bg-[#131815] px-5 py-2.5 font-mono-tech text-xs uppercase tracking-wider text-[#E7EBDD] transition hover:bg-[#79845A] hover:text-[#080A09]"
            >
              Deep-Dive Architecture <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Real Application Screenshots */}
        <div className="grid grid-cols-1 gap-4 lg:col-span-7">
          <div className="overflow-hidden border border-[#232B26] bg-[#050706]">
            <div className="flex items-center justify-between border-b border-[#232B26] bg-[#101412] px-3 py-2 font-mono-tech text-[10px] text-[#A7B09F]">
              <span>PRIMARY INTERFACE CAPTURE</span>
              <span className="text-[#79845A]">VERIFIED BUILD</span>
            </div>
            <img
              src={active.primaryScreen}
              alt={active.primaryAlt}
              loading="lazy"
              className="aspect-video w-full object-cover object-top"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="overflow-hidden border border-[#232B26] bg-[#050706]">
              <img
                src={active.secondaryScreen}
                alt={active.secondaryAlt}
                loading="lazy"
                className="aspect-video w-full object-cover object-top"
              />
            </div>
            <div className="flex flex-col justify-between border border-[#232B26] bg-[#101412] p-4">
              <p className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-[#79845A]">
                SAFE DEMO POLICY
              </p>
              <p className="text-xs leading-relaxed text-[#A7B09F]">
                All captures use fictional demonstration units (Alpha Squadron, Recon Wing,
                Bravo Battery) and zero sensitive operational data.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
