import React, { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Lock, Menu, Shield, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const PUBLIC_NAV = [
  { to: "/platform", label: "Platform" },
  { to: "/geospatial", label: "Geospatial" },
  { to: "/operations", label: "Operations" },
  { to: "/intelligence", label: "Intelligence" },
  { to: "/security-overview", label: "Security" },
  { to: "/media", label: "Media" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
];

export const PublicLayout: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { token, user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const portalTarget = token
    ? user?.role === "commander"
      ? "/dashboard"
      : "/field"
    : "/login";

  return (
    <div className="flex min-h-screen flex-col bg-[#080A09] text-[#E7EBDD]">
      {/* Fixed Architectural Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#232B26] bg-[#080A09]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between px-5 sm:px-10">
          <Link to="/" className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center border border-[#79845A]/50 bg-[#151B17] text-[#79845A]">
              <Shield className="h-4 w-4" />
            </span>
            <span className="font-display text-sm font-bold tracking-[0.14em] text-[#E7EBDD]">
              SAINIK OS
            </span>
          </Link>

          <nav
            aria-label="Primary public navigation"
            className="hidden items-center gap-5 text-[11px] font-medium uppercase tracking-[0.14em] xl:flex"
          >
            {PUBLIC_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `transition ${
                    isActive
                      ? "text-[#E7EBDD] underline decoration-[#79845A] underline-offset-8"
                      : "text-[#A7B09F] hover:text-[#E7EBDD]"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <Link
              to={portalTarget}
              className="inline-flex items-center gap-2 border border-[#79845A] bg-[#79845A] px-4 py-2 font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#080A09] transition hover:bg-[#D6BA82]"
            >
              <Lock className="h-3.5 w-3.5" />
              {token ? "Open Portal" : "Commander Dashboard"}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle public navigation"
              className="border border-[#2B352E] p-2 text-[#A7B09F] xl:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            aria-label="Mobile public navigation"
            className="border-t border-[#232B26] bg-[#0B0E0C] px-5 py-4 xl:hidden"
          >
            <div className="grid grid-cols-2 gap-3 text-xs uppercase tracking-widest text-[#A7B09F]">
              {PUBLIC_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    isActive ? "font-semibold text-[#E7EBDD]" : "hover:text-[#E7EBDD]"
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Monolithic Dark Footer */}
      <footer className="border-t border-[#232B26] bg-[#050706] text-[#A7B09F]">
        <div className="mx-auto max-w-[1360px] px-5 py-16 sm:px-10">
          <div className="grid grid-cols-1 gap-10 border-b border-[#1D241F] pb-12 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-2.5 text-[#E7EBDD]">
                <Shield className="h-4 w-4 text-[#79845A]" />
                <span className="font-display text-sm font-bold tracking-[0.14em]">
                  SAINIK OS
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed">
                Tactical asset management, India-wide geospatial intelligence, GeoTwin 3D
                visualization, and offline-first field operations.
              </p>
            </div>
            <div>
              <p className="font-mono-tech mb-3 text-[11px] uppercase tracking-widest text-[#E7EBDD]">
                Architecture
              </p>
              <ul className="space-y-2 text-xs">
                <li><Link to="/platform" className="hover:text-[#E7EBDD]">Platform Overview</Link></li>
                <li><Link to="/geospatial" className="hover:text-[#E7EBDD]">Geospatial Intelligence</Link></li>
                <li><Link to="/operations" className="hover:text-[#E7EBDD]">Field &amp; Fleet Operations</Link></li>
                <li><Link to="/intelligence" className="hover:text-[#E7EBDD]">AI &amp; Intelligence</Link></li>
              </ul>
            </div>
            <div>
              <p className="font-mono-tech mb-3 text-[11px] uppercase tracking-widest text-[#E7EBDD]">
                Trust &amp; Access
              </p>
              <ul className="space-y-2 text-xs">
                <li><Link to="/security-overview" className="hover:text-[#E7EBDD]">Security &amp; RBAC</Link></li>
                <li><Link to="/media" className="hover:text-[#E7EBDD]">Media &amp; Demonstrations</Link></li>
                <li><Link to="/about" className="hover:text-[#E7EBDD]">About SAINIK OS</Link></li>
                <li><Link to={portalTarget} className="hover:text-[#E7EBDD]">Commander Portal Login</Link></li>
              </ul>
            </div>
            <div>
              <p className="font-mono-tech mb-3 text-[11px] uppercase tracking-widest text-[#E7EBDD]">
                Inquiries
              </p>
              <p className="text-xs">Submit evaluation requests via the Command Inquiry Form.</p>
              <Link
                to="/contact"
                className="mt-3 inline-block border border-[#344238] px-3 py-1.5 font-mono-tech text-[10px] uppercase tracking-wider text-[#E7EBDD] hover:border-[#79845A]"
              >
                Request Demo →
              </Link>
            </div>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 text-[11px]">
            <p>© {new Date().getFullYear()} SAINIK OS. All rights reserved.</p>
            <p className="font-mono-tech">PRIVATE PORTAL BOUNDARY ENFORCED · JWT + RBAC</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
