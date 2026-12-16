import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  AlertOctagon,
  Bell,
  Bot,
  ClipboardCheck,
  FileBarChart2,
  Lock,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Package,
  Shield,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { StatusBadge } from "./StatusBadge";

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const { unreadCount, recentFaults, markAllRead, online, syncStats } =
    useNotifications();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const navigate = useNavigate();

  const isCommander = user?.role === "commander";

  const navItems = [
    ...(isCommander
      ? [
          { to: "/dashboard", label: "Commander Dashboard", icon: LayoutDashboard },
          { to: "/planner", label: "Readiness Planner", icon: ClipboardCheck },
          { to: "/security", label: "Security & Anomalies", icon: Lock },
        ]
      : []),
    { to: "/map", label: "ForceView Live Map", icon: MapIcon },
    { to: "/assets", label: "Asset Management", icon: Truck },
    { to: "/faults", label: "Fault Management", icon: AlertOctagon },
    { to: "/inventory", label: "Inventory & Spares", icon: Package },
    { to: "/maintenance", label: "Maintenance Ops", icon: Wrench },
    { to: "/reports", label: "Reports & Exports", icon: FileBarChart2 },
    { to: "/assistant", label: "Maintenance Assistant", icon: Bot },
    { to: "/field", label: "Field Reporting", icon: Wrench },
  ];

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen bg-[#080A09] text-[#E7EBDD]">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#232B26] bg-[#0B0E0C] transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#232B26] px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center border border-[#79845A]/40 bg-[#151B17] text-[#79845A]">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold tracking-[0.12em] text-[#E7EBDD]">
                SAINIK OS
              </p>
              <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#79845A]">
                Command Suite
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-[#A7B09F] hover:bg-white/5 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/dashboard"}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#79845A]/15 text-[#79845A] border border-[#79845A]/30"
                      : "text-[#A7B09F] hover:bg-white/5 hover:text-[#E7EBDD] border border-transparent"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-[#344238] p-4">
          <div className="rounded-lg bg-[#202C24] p-3">
            <p className="truncate text-sm font-medium text-[#E7EBDD]">
              {user?.full_name}
            </p>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-xs capitalize text-[#79845A]">
                {user?.role}
              </span>
              <span className="font-mono text-[11px] text-[#A7B09F]">
                @{user?.username}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 border border-[#2B352E] bg-white/5 px-3 py-2 font-mono-tech text-[11px] uppercase tracking-wider text-[#A7B09F] transition hover:border-[#C65B50]/40 hover:bg-[#C65B50]/10 hover:text-[#C65B50]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
          <NavLink
            to="/showcase"
            className="mt-2 block text-center font-mono-tech text-[10px] uppercase tracking-widest text-[#A7B09F]/70 hover:text-[#E7EBDD]"
          >
            View Public Showcase ↗
          </NavLink>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#232B26] bg-[#080A09]/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-[#344238] p-2 text-[#A7B09F] hover:bg-white/5 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2.5 sm:flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  online ? "bg-[#526B45]" : "bg-[#D5A441]"
                }`}
              />
              <span className="text-xs font-medium tracking-wide text-[#A7B09F]">
                {online
                  ? "SECTOR-7 TELEMETRY LINK ACTIVE"
                  : "OFFLINE — LOCAL QUEUE ACTIVE"}
              </span>
              {syncStats.pending > 0 && (
                <span className="rounded-full border border-[#D5A441]/40 bg-[#D5A441]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#D5A441]">
                  {syncStats.pending} PENDING
                </span>
              )}
            </div>
          </div>

          <div className="relative flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((o) => !o);
                markAllRead();
              }}
              className="relative rounded-lg border border-[#344238] bg-[#202C24] p-2 text-[#A7B09F] hover:text-[#E7EBDD]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C65B50] px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 z-50 w-80 rounded-lg border border-[#344238] bg-[#202C24] p-3 shadow-2xl">
                <div className="mb-2 flex items-center justify-between border-b border-[#344238] pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#79845A]">
                    Recent Fault Alerts
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-[#A7B09F] hover:text-[#E7EBDD]"
                  >
                    Close
                  </button>
                </div>
                {recentFaults.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#A7B09F]">
                    No recent faults reported.
                  </p>
                ) : (
                  <ul className="max-h-64 space-y-2 overflow-y-auto">
                    {recentFaults.slice(0, 6).map((f) => (
                      <li
                        key={f.id}
                        className="rounded-lg border border-white/5 bg-[#101713]/70 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#79845A]">
                            {f.asset_code}
                          </span>
                          <StatusBadge value={f.severity} />
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-[#E7EBDD]">
                          {f.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#A7B09F]">
                          By {f.reported_by_name}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
