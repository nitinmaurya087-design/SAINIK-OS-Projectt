import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  AlertOctagon,
  Bell,
  FileBarChart2,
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
      ? [{ to: "/", label: "Commander Dashboard", icon: LayoutDashboard }]
      : []),
    { to: "/map", label: "ForceView Live Map", icon: MapIcon },
    { to: "/assets", label: "Asset Management", icon: Truck },
    { to: "/faults", label: "Fault Management", icon: AlertOctagon },
    { to: "/inventory", label: "Inventory & Spares", icon: Package },
    { to: "/maintenance", label: "Maintenance Ops", icon: Wrench },
    { to: "/reports", label: "Reports & Exports", icon: FileBarChart2 },
    { to: "/field", label: "Field Reporting", icon: Wrench },
  ];

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen bg-[#0B1220] text-[#F5F2EB]">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-white/10 bg-[#111A2C] transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#C8A96B]/15 text-[#C8A96B]">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-wider text-[#F5F2EB]">
                SAINIK OS
              </p>
              <p className="text-[11px] uppercase tracking-widest text-[#94A3B8]">
                Command Suite
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-[#94A3B8] hover:bg-white/5 lg:hidden"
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
                end={item.to === "/"}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#C8A96B]/15 text-[#C8A96B] border border-[#C8A96B]/30"
                      : "text-[#94A3B8] hover:bg-white/5 hover:text-[#F5F2EB] border border-transparent"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-lg bg-[#172235] p-3">
            <p className="truncate text-sm font-medium text-[#F5F2EB]">
              {user?.full_name}
            </p>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-xs capitalize text-[#C8A96B]">
                {user?.role}
              </span>
              <span className="font-mono text-[11px] text-[#94A3B8]">
                @{user?.username}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-[#94A3B8] transition hover:border-[#EF4444]/40 hover:bg-[#EF4444]/10 hover:text-[#EF4444]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-white/10 bg-[#0B1220]/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-white/10 p-2 text-[#94A3B8] hover:bg-white/5 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2.5 sm:flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  online ? "bg-[#22C55E]" : "bg-[#F59E0B]"
                }`}
              />
              <span className="text-xs font-medium tracking-wide text-[#94A3B8]">
                {online
                  ? "SECTOR-7 TELEMETRY LINK ACTIVE"
                  : "OFFLINE — LOCAL QUEUE ACTIVE"}
              </span>
              {syncStats.pending > 0 && (
                <span className="rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F59E0B]">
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
              className="relative rounded-lg border border-white/10 bg-[#172235] p-2 text-[#94A3B8] hover:text-[#F5F2EB]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 z-50 w-80 rounded-xl border border-white/10 bg-[#172235] p-3 shadow-2xl">
                <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#C8A96B]">
                    Recent Fault Alerts
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-xs text-[#94A3B8] hover:text-[#F5F2EB]"
                  >
                    Close
                  </button>
                </div>
                {recentFaults.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#94A3B8]">
                    No recent faults reported.
                  </p>
                ) : (
                  <ul className="max-h-64 space-y-2 overflow-y-auto">
                    {recentFaults.slice(0, 6).map((f) => (
                      <li
                        key={f.id}
                        className="rounded-lg border border-white/5 bg-[#0B1220]/70 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-[#C8A96B]">
                            {f.asset_code}
                          </span>
                          <StatusBadge value={f.severity} />
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-[#F5F2EB]">
                          {f.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#94A3B8]">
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
