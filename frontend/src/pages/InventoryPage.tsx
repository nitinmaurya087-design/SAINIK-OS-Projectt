import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownUp,
  History,
  Package,
  Plus,
  Radar,
  Search,
  Wrench,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { enterpriseApi, extractErrorMessage, inventoryApi } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import type {
  InventoryFormPayload,
  InventoryItem,
  SparePartsRadarData,
  StockMovement,
} from "../types";

const CATEGORIES = ["Electronics", "Hydraulics", "Drivetrain", "Consumable", "Spare Part"];

const EMPTY_FORM: InventoryFormPayload = {
  item_code: "",
  name: "",
  category: "Electronics",
  is_spare_part: true,
  compatible_asset_types: "",
  description: "",
  unit: "units",
  quantity_available: 0,
  minimum_stock_level: 5,
  location: "Depot Alpha",
  condition: "serviceable",
};

export const InventoryPage: React.FC = () => {
  const { user } = useAuth();
  const { pushToast } = useNotifications();
  const isCommander = user?.role === "commander";

  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [spareOnly, setSpareOnly] = useState(false);
  const [tab, setTab] = useState<"catalogue" | "movements" | "radar">("catalogue");
  const [radar, setRadar] = useState<SparePartsRadarData | null>(null);

  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState<InventoryFormPayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [actionItem, setActionItem] = useState<InventoryItem | null>(null);
  const [actionMode, setActionMode] = useState<"adjust" | "reserve" | "issue" | "return">("issue");
  const [actionQty, setActionQty] = useState<number>(1);
  const [actionNotes, setActionNotes] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const fetchInventory = useCallback(async () => {
    try {
      const [itemData, movData] = await Promise.all([
        inventoryApi.list({
          search: search.trim() || undefined,
          category: categoryFilter !== "all" ? categoryFilter : undefined,
          stock_level: stockFilter !== "all" ? stockFilter : undefined,
          spare_parts_only: spareOnly,
        }),
        inventoryApi.movements(),
      ]);
      setItems(itemData);
      setMovements(movData);
      enterpriseApi.getSparePartsRadar().then(setRadar).catch(() => {});
      setError(null);
      setSelectedItem((prev) =>
        prev ? itemData.find((i) => i.id === prev.id) ?? null : null
      );
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load inventory"));
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, stockFilter, spareOnly]);

  useEffect(() => {
    const t = window.setTimeout(fetchInventory, 180);
    return () => window.clearTimeout(t);
  }, [fetchInventory]);

  const categories = useMemo(() => {
    const s = new Set(CATEGORIES);
    items.forEach((i) => s.add(i.category));
    return Array.from(s);
  }, [items]);

  const openCreate = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (item: InventoryItem) => {
    setEditingItem(item);
    setForm({
      item_code: item.item_code,
      name: item.name,
      category: item.category,
      is_spare_part: item.is_spare_part,
      compatible_asset_types: item.compatible_asset_types,
      description: item.description,
      unit: item.unit,
      quantity_available: item.quantity_available,
      minimum_stock_level: item.minimum_stock_level,
      location: item.location,
      condition: item.condition,
    });
    setFormOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingItem) {
        const updated = await inventoryApi.update(editingItem.id, form);
        pushToast({
          title: "Item Updated",
          message: `${updated.item_code} saved.`,
          variant: "success",
        });
      } else {
        const created = await inventoryApi.create(form);
        pushToast({
          title: "Item Added",
          message: `${created.item_code} registered in depot.`,
          variant: "success",
        });
      }
      setFormOpen(false);
      await fetchInventory();
    } catch (err) {
      pushToast({
        title: "Save Failed",
        message: extractErrorMessage(err, "Could not save inventory item"),
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStockAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionItem) return;
    setActionBusy(true);
    try {
      if (actionMode === "adjust") {
        await inventoryApi.adjust(actionItem.id, actionQty, actionNotes);
      } else {
        await inventoryApi.partAction(
          actionItem.id,
          actionMode,
          Math.abs(actionQty),
          actionNotes
        );
      }
      pushToast({
        title: "Stock Updated",
        message: `${actionItem.item_code} (${actionMode}) recorded.`,
        variant: "success",
      });
      setActionItem(null);
      setActionNotes("");
      await fetchInventory();
    } catch (err) {
      pushToast({
        title: "Stock Action Failed",
        message: extractErrorMessage(err, "Unable to update stock"),
        variant: "error",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const renderStockBadge = (item: InventoryItem) => {
    if (item.quantity_available === 0) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#EF4444]/40 bg-[#EF4444]/15 px-2.5 py-0.5 text-xs font-semibold text-[#EF4444]">
          Out of Stock
        </span>
      );
    }
    if (item.quantity_available <= item.minimum_stock_level) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2.5 py-0.5 text-xs font-semibold text-[#F59E0B]">
          <AlertTriangle className="h-3 w-3" /> Low Stock
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full border border-[#22C55E]/30 bg-[#22C55E]/15 px-2.5 py-0.5 text-xs text-[#22C55E]">
        Healthy
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#F5F2EB] sm:text-2xl">
            Inventory &amp; Spare Parts
          </h1>
          <p className="mt-0.5 text-sm text-[#94A3B8]">
            Demo depot stock levels, spare-part issue/return, and movement audit log
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("catalogue")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
              tab === "catalogue"
                ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
                : "border-white/10 bg-[#172235] text-[#94A3B8]"
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            Catalogue ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("movements")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
              tab === "movements"
                ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
                : "border-white/10 bg-[#172235] text-[#94A3B8]"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Movements ({movements.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("radar")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
              tab === "radar"
                ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
                : "border-white/10 bg-[#172235] text-[#94A3B8]"
            }`}
          >
            <Radar className="h-3.5 w-3.5" />
            Spare Parts Radar
          </button>
          {isCommander && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C8A96B] px-3.5 py-1.5 text-xs font-semibold text-[#0B1220] hover:bg-[#D6BA82]"
            >
              <Plus className="h-4 w-4" />
              Add Item
            </button>
          )}
        </div>
      </div>

      {tab === "catalogue" && (
        <>
          {/* Filters */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#172235] p-4 sm:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code or name..."
                aria-label="Search inventory"
                className="w-full rounded-lg border border-white/10 bg-[#0B1220] py-2 pl-9 pr-3 text-sm text-[#F5F2EB] placeholder-[#94A3B8]/60 focus:border-[#C8A96B] focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#C8A96B] focus:outline-none"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              aria-label="Filter by stock level"
              className="rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB] focus:border-[#C8A96B] focus:outline-none"
            >
              <option value="all">All Stock Levels</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
              <option value="healthy">Healthy Stock</option>
            </select>

            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]">
              <input
                type="checkbox"
                checked={spareOnly}
                onChange={(e) => setSpareOnly(e.target.checked)}
                className="accent-[#C8A96B]"
              />
              <span>Spare Parts Only</span>
            </label>
          </div>

          {error && (
            <div className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-4 text-sm text-[#EF4444]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div
              className={`overflow-hidden rounded-xl border border-white/10 bg-[#172235] ${
                selectedItem ? "xl:col-span-2" : "xl:col-span-3"
              }`}
            >
              {loading ? (
                <div className="flex h-48 items-center justify-center text-sm text-[#94A3B8]">
                  Loading inventory catalogue...
                </div>
              ) : items.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#94A3B8]">
                  No inventory items match your filters.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead className="border-b border-white/10 bg-[#111A2C] text-xs uppercase tracking-wider text-[#94A3B8]">
                      <tr>
                        <th className="px-4 py-3 font-medium">Code</th>
                        <th className="px-4 py-3 font-medium">Item</th>
                        <th className="px-4 py-3 font-medium">Category</th>
                        <th className="px-4 py-3 font-medium">Available</th>
                        <th className="px-4 py-3 font-medium">Reserved</th>
                        <th className="px-4 py-3 font-medium">Status</th>
                        {isCommander && (
                          <th className="px-4 py-3 text-right font-medium">
                            Stock Action
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {items.map((item) => (
                        <tr
                          key={item.id}
                          onClick={() => setSelectedItem(item)}
                          className={`cursor-pointer transition hover:bg-white/[0.03] ${
                            selectedItem?.id === item.id ? "bg-[#C8A96B]/10" : ""
                          }`}
                        >
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#C8A96B]">
                            {item.item_code}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#F5F2EB]">{item.name}</p>
                            <p className="text-xs text-[#94A3B8]">{item.location}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#94A3B8]">
                            {item.category}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#F5F2EB]">
                            {item.quantity_available} {item.unit}{" "}
                            <span className="text-[#94A3B8]">
                              (min {item.minimum_stock_level})
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#94A3B8]">
                            {item.reserved_quantity}
                          </td>
                          <td className="px-4 py-3">{renderStockBadge(item)}</td>
                          {isCommander && (
                            <td
                              className="px-4 py-3 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setActionItem(item);
                                  setActionMode("issue");
                                  setActionQty(1);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B1220] px-2.5 py-1 text-xs text-[#C8A96B] hover:border-[#C8A96B]/40"
                              >
                                <ArrowDownUp className="h-3.5 w-3.5" />
                                Manage
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {selectedItem && (
              <div className="rounded-xl border border-white/10 bg-[#172235] p-5">
                <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#C8A96B]">
                      {selectedItem.item_code}
                    </span>
                    <h2 className="text-lg font-semibold text-[#F5F2EB]">
                      {selectedItem.name}
                    </h2>
                    <p className="text-xs text-[#94A3B8]">
                      {selectedItem.category} • {selectedItem.location}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="rounded p-1 text-[#94A3B8] hover:bg-white/10"
                    aria-label="Close item detail"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[#94A3B8]">Stock Status</span>
                    {renderStockBadge(selectedItem)}
                  </div>
                  <p className="rounded-lg bg-[#0B1220]/70 p-3 text-sm text-[#F5F2EB]">
                    {selectedItem.description || "No description provided."}
                  </p>
                  <div className="rounded-lg bg-[#0B1220]/70 p-3">
                    <span className="text-[#94A3B8]">Compatible Assets</span>
                    <p className="mt-1 font-medium text-[#F5F2EB]">
                      {selectedItem.compatible_asset_types || "General Depot"}
                    </p>
                  </div>
                  {isCommander && (
                    <button
                      type="button"
                      onClick={() => openEdit(selectedItem)}
                      className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-xs font-medium text-[#F5F2EB] hover:border-[#C8A96B]/40"
                    >
                      Edit Item Metadata
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {tab === "radar" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#172235] p-5">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[#C8A96B]">
                Category Stock Health (%)
              </h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={radar?.radar_series || []}>
                    <XAxis dataKey="category" stroke="#94A3B8" fontSize={12} />
                    <YAxis stroke="#94A3B8" fontSize={12} domain={[0, 100]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0B1220",
                        border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: "8px",
                        color: "#F5F2EB",
                      }}
                    />
                    <Bar dataKey="health_pct" fill="#C8A96B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#172235] p-5">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[#C8A96B]">
                Priority Shortages ({radar?.shortage_count ?? 0})
              </h2>
              {!radar || radar.shortages.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#94A3B8]">
                  All spare parts are above minimum stock levels.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {radar.shortages.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0B1220]/70 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-[#C8A96B]">
                          {s.item_code}
                        </span>{" "}
                        <span className="font-medium text-[#F5F2EB]">{s.name}</span>
                        <p className="text-[#94A3B8]">
                          Avail: {s.quantity_available} / Min: {s.minimum_stock_level} • Suggest +{s.suggested_replenish}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          s.severity === "critical"
                            ? "bg-[#EF4444]/20 text-[#EF4444]"
                            : "bg-[#F59E0B]/20 text-[#F59E0B]"
                        }`}
                      >
                        {s.severity}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "movements" && (
        <div className="overflow-hidden rounded-xl border border-white/10 bg-[#172235]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-white/10 bg-[#111A2C] text-xs uppercase tracking-wider text-[#94A3B8]">
                <tr>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Item</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Delta</th>
                  <th className="px-4 py-3 font-medium">Performed By</th>
                  <th className="px-4 py-3 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 text-xs text-[#94A3B8]">
                      {new Date(m.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold text-[#C8A96B]">
                        {m.item_code}
                      </span>{" "}
                      <span className="text-xs text-[#F5F2EB]">{m.item_name}</span>
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-[#F5F2EB]">
                      {m.movement_type}
                    </td>
                    <td
                      className={`px-4 py-3 font-mono text-xs font-semibold ${
                        m.quantity_delta >= 0 ? "text-[#22C55E]" : "text-[#F59E0B]"
                      }`}
                    >
                      {m.quantity_delta >= 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#94A3B8]">
                      {m.performed_by_name}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#94A3B8]">{m.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stock Action Modal */}
      {actionItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#172235] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <span className="font-mono text-xs text-[#C8A96B]">
                  {actionItem.item_code}
                </span>
                <h2 className="text-base font-semibold text-[#F5F2EB]">
                  {actionItem.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActionItem(null)}
                className="rounded p-1 text-[#94A3B8] hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleStockAction} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Action</label>
                <select
                  value={actionMode}
                  onChange={(e) =>
                    setActionMode(
                      e.target.value as "adjust" | "reserve" | "issue" | "return"
                    )
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
                >
                  <option value="issue">Issue Spare Part</option>
                  <option value="reserve">Reserve for Maintenance</option>
                  <option value="return">Return Unused Part</option>
                  <option value="adjust">Manual Stock Adjustment (+/-)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">
                  Quantity ({actionItem.unit})
                </label>
                <input
                  type="number"
                  required
                  value={actionQty}
                  onChange={(e) => setActionQty(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 font-mono text-sm text-[#F5F2EB]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">Notes</label>
                <input
                  type="text"
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder="Reference maintenance or depot reason..."
                  className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActionItem(null)}
                  className="rounded-lg border border-white/10 px-4 py-2 text-xs text-[#94A3B8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C8A96B] px-4 py-2 text-xs font-semibold text-[#0B1220] hover:bg-[#D6BA82]"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  {actionBusy ? "Applying..." : "Confirm Stock Action"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#172235] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-lg font-semibold text-[#F5F2EB]">
                {editingItem ? `Edit ${editingItem.item_code}` : "Add Inventory Item"}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded p-1 text-[#94A3B8]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Item Code (e.g. SP-09)"
                  value={form.item_code}
                  onChange={(e) => setForm({ ...form, item_code: e.target.value })}
                  className="rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
                />
                <input
                  type="text"
                  required
                  placeholder="Item Name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  disabled={Boolean(editingItem)}
                  placeholder="Initial Qty"
                  value={form.quantity_available}
                  onChange={(e) =>
                    setForm({ ...form, quantity_available: Number(e.target.value) })
                  }
                  className="rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 font-mono text-sm text-[#F5F2EB] disabled:opacity-50"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Min Stock"
                  value={form.minimum_stock_level}
                  onChange={(e) =>
                    setForm({ ...form, minimum_stock_level: Number(e.target.value) })
                  }
                  className="rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 font-mono text-sm text-[#F5F2EB]"
                />
              </div>
              <input
                type="text"
                placeholder="Compatible Asset Types (comma-separated)"
                value={form.compatible_asset_types}
                onChange={(e) =>
                  setForm({ ...form, compatible_asset_types: e.target.value })
                }
                className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
              />
              <textarea
                rows={2}
                placeholder="Description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-lg border border-white/10 bg-[#0B1220] px-3 py-2 text-sm text-[#F5F2EB]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-white/10 px-4 py-2 text-xs text-[#94A3B8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#C8A96B] px-4 py-2 text-xs font-semibold text-[#0B1220]"
                >
                  {saving ? "Saving..." : "Save Item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
