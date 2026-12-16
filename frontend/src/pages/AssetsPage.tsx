import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Edit2,
  Eye,
  MapPin,
  Navigation,
  Plus,
  QrCode,
  Search,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import {
  assetsApi,
  enterpriseApi,
  extractErrorMessage,
  intelligenceApi,
  type AssetRiskResult,
} from "../api/client";
import { StatusBadge } from "../components/StatusBadge";
import { OfflineBanner } from "../components/OfflineBanner";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { cacheAssetsLocally, getCachedAssets } from "../db/faultRepository";
import { getModuleCache, isOfflineOrNetworkError, setModuleCache } from "../db/pageCache";
import type { Asset, AssetFormPayload, AssetStatus } from "../types";

const ASSET_TYPES = [
  "Armored Carrier",
  "Recon Drone",
  "Logistics Truck",
  "Command Jeep",
  "Artillery Tractor",
  "Signal Relay",
];

const EMPTY_FORM: AssetFormPayload = {
  code: "",
  name: "",
  asset_type: "Armored Carrier",
  status: "operational",
  unit_name: "Alpha Squadron",
  latitude: 26.9124,
  longitude: 70.9083,
  heading: 0,
  speed_kmh: 0,
};

export const AssetsPage: React.FC = () => {
  const { user } = useAuth();
  const { online = true, pushToast } = useNotifications();
  const isCommander = user?.role === "commander";

  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [selectedRisk, setSelectedRisk] = useState<AssetRiskResult | null>(null);

  useEffect(() => {
    if (!selectedAsset?.id) {
      setSelectedRisk(null);
      return;
    }
    let cancelled = false;
    intelligenceApi
      .getAssetRisk(selectedAsset.id)
      .then((data) => {
        if (!cancelled) setSelectedRisk(data);
      })
      .catch(() => {
        if (!cancelled) setSelectedRisk(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAsset?.id]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [form, setForm] = useState<AssetFormPayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [qrAsset, setQrAsset] = useState<Asset | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState<string>("");

  const openQrModal = async (asset: Asset) => {
    setQrAsset(asset);
    setQrDataUrl(null);
    try {
      const token = await enterpriseApi.getQrToken(asset.id);
      setQrPayload(token.qr_payload);
      const url = await QRCode.toDataURL(token.qr_payload, {
        width: 240,
        margin: 2,
      });
      setQrDataUrl(url);
    } catch {
      const fallback = JSON.stringify({ code: asset.code, id: asset.id });
      setQrPayload(fallback);
      const url = await QRCode.toDataURL(fallback, { width: 240, margin: 2 });
      setQrDataUrl(url);
    }
  };

  const fetchAssets = useCallback(async () => {
    if (!online) {
      const cached = await getModuleCache<Asset[]>("assets");
      const fallback = cached?.data ?? (await getCachedAssets());
      if (fallback.length > 0) {
        setAssets(fallback);
        setCachedAt(cached?.cachedAt ?? null);
      }
      setError(null);
      setLoading(false);
      return;
    }
    try {
      const data = await assetsApi.list({
        search: search.trim() || undefined,
        asset_type: typeFilter !== "all" ? typeFilter : undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
      });
      setAssets(data);
      setError(null);
      setCachedAt(null);
      if (!search.trim() && typeFilter === "all" && statusFilter === "all") {
        void cacheAssetsLocally(data);
        void setModuleCache("assets", data);
      }
      setSelectedAsset((prev) =>
        prev ? data.find((a) => a.id === prev.id) ?? null : null
      );
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        const cached = await getModuleCache<Asset[]>("assets");
        const fallback = cached?.data ?? (await getCachedAssets());
        if (fallback.length > 0) {
          setAssets(fallback);
          setCachedAt(cached?.cachedAt ?? null);
        }
        setError(null);
      } else {
        setError(extractErrorMessage(err, "Failed to load assets"));
      }
    } finally {
      setLoading(false);
    }
  }, [online, search, typeFilter, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(fetchAssets, 180);
    return () => window.clearTimeout(timer);
  }, [fetchAssets]);

  const availableTypes = useMemo(() => {
    const set = new Set(ASSET_TYPES);
    assets.forEach((a) => set.add(a.asset_type));
    return Array.from(set);
  }, [assets]);

  const openCreateModal = () => {
    setEditingAsset(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (asset: Asset) => {
    setEditingAsset(asset);
    setForm({
      code: asset.code,
      name: asset.name,
      asset_type: asset.asset_type,
      status: asset.status,
      unit_name: asset.unit_name,
      latitude: asset.latitude,
      longitude: asset.longitude,
      heading: asset.heading,
      speed_kmh: asset.speed_kmh,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (editingAsset) {
        const updated = await assetsApi.update(editingAsset.id, form);
        pushToast({
          title: "Asset Updated",
          message: `${updated.code} (${updated.name}) saved.`,
          variant: "success",
        });
      } else {
        const created = await assetsApi.create(form);
        pushToast({
          title: "Asset Registered",
          message: `${created.code} (${created.name}) added to fleet.`,
          variant: "success",
        });
      }
      setFormOpen(false);
      await fetchAssets();
    } catch (err) {
      setFormError(extractErrorMessage(err, "Unable to save asset"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await assetsApi.remove(deleteTarget.id);
      pushToast({
        title: "Asset Removed",
        message: `${deleteTarget.code} has been decommissioned.`,
        variant: "info",
      });
      if (selectedAsset?.id === deleteTarget.id) {
        setSelectedAsset(null);
      }
      setDeleteTarget(null);
      await fetchAssets();
    } catch (err) {
      pushToast({
        title: "Delete Failed",
        message: extractErrorMessage(err, "Could not delete asset"),
        variant: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <OfflineBanner
        online={online}
        cachedAt={cachedAt}
        hasCachedData={assets.length > 0}
        moduleName="Asset Management"
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#E7EBDD] sm:text-2xl">
            Asset Management
          </h1>
          <p className="mt-0.5 text-sm text-[#A7B09F]">
            Fleet registry, operational readiness, and unit telemetry
          </p>
        </div>

        {isCommander ? (
          <button
            type="button"
            disabled={!online}
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#79845A] px-4 py-2 text-sm font-semibold text-[#101713] transition hover:bg-[#D6BA82] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add Asset
          </button>
        ) : (
          <span className="inline-flex items-center rounded-lg border border-[#344238] bg-[#202C24] px-3 py-1.5 text-xs text-[#A7B09F]">
            Read-only access (Commander role required to modify fleet)
          </span>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#344238] bg-[#202C24] p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A7B09F]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, name, or unit..."
            aria-label="Search assets"
            className="w-full rounded-lg border border-[#344238] bg-[#101713] py-2 pl-9 pr-3 text-sm text-[#E7EBDD] placeholder-[#A7B09F]/60 focus:border-[#79845A] focus:outline-none"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by asset type"
          className="rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
        >
          <option value="all">All Asset Types</option>
          {availableTypes.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by asset status"
          className="rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="operational">Operational</option>
          <option value="faulty">Faulty</option>
          <option value="maintenance">Maintenance</option>
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-[#C65B50]/40 bg-[#C65B50]/10 p-4 text-sm text-[#C65B50]">
          {error}
        </div>
      )}

      {/* Table + Detail Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div
          className={`overflow-hidden rounded-lg border border-[#344238] bg-[#202C24] ${
            selectedAsset ? "xl:col-span-2" : "xl:col-span-3"
          }`}
        >
          {loading ? (
            <div className="flex h-48 items-center justify-center text-sm text-[#A7B09F]">
              Loading fleet registry...
            </div>
          ) : assets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Truck className="mb-2 h-8 w-8 text-[#A7B09F]/50" />
              <p className="text-sm font-medium text-[#E7EBDD]">No assets found</p>
              <p className="mt-1 text-xs text-[#A7B09F]">
                Try adjusting your search or filter criteria.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-[#344238] bg-[#19231D] text-xs uppercase tracking-wider text-[#A7B09F]">
                  <tr>
                    <th className="px-4 py-3 font-medium">Code</th>
                    <th className="px-4 py-3 font-medium">Asset</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Unit</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Coordinates</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {assets.map((asset) => {
                    const isSelected = selectedAsset?.id === asset.id;
                    return (
                      <tr
                        key={asset.id}
                        onClick={() => setSelectedAsset(asset)}
                        className={`cursor-pointer transition hover:bg-white/[0.03] ${
                          isSelected ? "bg-[#79845A]/10" : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#79845A]">
                          {asset.code}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#E7EBDD]">
                          {asset.name}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#A7B09F]">
                          {asset.asset_type}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#A7B09F]">
                          {asset.unit_name}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={asset.status} />
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#A7B09F]">
                          {asset.latitude.toFixed(4)}, {asset.longitude.toFixed(4)}
                        </td>
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openQrModal(asset)}
                              className="rounded p-1.5 text-[#A7B09F] hover:bg-white/10 hover:text-[#79845A]"
                              aria-label={`QR Code for ${asset.code}`}
                            >
                              <QrCode className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedAsset(asset)}
                              className="rounded p-1.5 text-[#A7B09F] hover:bg-white/10 hover:text-[#E7EBDD]"
                              aria-label={`View ${asset.code}`}
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            {isCommander && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(asset)}
                                  className="rounded p-1.5 text-[#A7B09F] hover:bg-white/10 hover:text-[#79845A]"
                                  aria-label={`Edit ${asset.code}`}
                                >
                                  <Edit2 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(asset)}
                                  className="rounded p-1.5 text-[#A7B09F] hover:bg-[#C65B50]/10 hover:text-[#C65B50]"
                                  aria-label={`Delete ${asset.code}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Asset Detail Panel */}
        {selectedAsset && (
          <div className="rounded-lg border border-[#344238] bg-[#202C24] p-5">
            <div className="flex items-start justify-between gap-2 border-b border-[#344238] pb-4">
              <div>
                <span className="font-mono text-xs font-semibold text-[#79845A]">
                  {selectedAsset.code}
                </span>
                <h2 className="text-lg font-semibold text-[#E7EBDD]">
                  {selectedAsset.name}
                </h2>
                <p className="text-xs text-[#A7B09F]">
                  {selectedAsset.asset_type} • {selectedAsset.unit_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAsset(null)}
                className="rounded p-1 text-[#A7B09F] hover:bg-white/10 hover:text-[#E7EBDD]"
                aria-label="Close detail panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#A7B09F]">Operational Status</span>
                <StatusBadge value={selectedAsset.status} />
              </div>

              <div className="rounded-lg bg-[#101713]/70 p-3">
                <div className="flex items-center gap-1.5 text-xs text-[#A7B09F]">
                  <MapPin className="h-3.5 w-3.5 text-[#79845A]" />
                  <span>GPS Coordinates</span>
                </div>
                <p className="mt-1 font-mono text-sm text-[#E7EBDD]">
                  {selectedAsset.latitude.toFixed(6)}, {selectedAsset.longitude.toFixed(6)}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-[#101713]/70 p-3">
                  <div className="flex items-center gap-1.5 text-xs text-[#A7B09F]">
                    <Navigation className="h-3.5 w-3.5 text-[#79845A]" />
                    <span>Heading</span>
                  </div>
                  <p className="mt-1 font-mono text-sm text-[#E7EBDD]">
                    {selectedAsset.heading}°
                  </p>
                </div>
                <div className="rounded-lg bg-[#101713]/70 p-3">
                  <span className="text-xs text-[#A7B09F]">Speed</span>
                  <p className="mt-1 font-mono text-sm text-[#E7EBDD]">
                    {selectedAsset.speed_kmh} km/h
                  </p>
                </div>
              </div>

              {selectedRisk && (
                <div className="rounded-lg border border-[#344238] bg-[#101713]/70 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase tracking-wider text-[#79845A]">
                      Predictive Risk (Demo)
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        selectedRisk.risk_level === "HIGH"
                          ? "bg-[#C65B50]/20 text-[#C65B50]"
                          : selectedRisk.risk_level === "MEDIUM"
                          ? "bg-[#D5A441]/20 text-[#D5A441]"
                          : "bg-[#526B45]/25 text-[#E7EBDD]"
                      }`}
                    >
                      {selectedRisk.risk_level} · {Math.round(selectedRisk.risk_probability * 100)}%
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#A7B09F]">
                    Est. days to failure: {selectedRisk.estimated_days_to_failure}d
                  </p>
                  <ul className="mt-1.5 space-y-0.5 text-[11px] text-[#E7EBDD]">
                    {selectedRisk.top_reasons.slice(0, 3).map((r) => (
                      <li key={r.feature}>
                        • {r.label}: <span className="font-mono text-[#A7B09F]">{r.value}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="border-t border-[#344238] pt-3 text-xs text-[#A7B09F]">
                <p>
                  Last telemetry:{" "}
                  <span className="text-[#E7EBDD]">
                    {new Date(selectedAsset.last_updated).toLocaleString()}
                  </span>
                </p>
                <p className="mt-1">
                  Registered:{" "}
                  <span className="text-[#E7EBDD]">
                    {new Date(selectedAsset.created_at).toLocaleDateString()}
                  </span>
                </p>
              </div>

              {isCommander && (
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedAsset)}
                    className="flex-1 rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-xs font-medium text-[#E7EBDD] hover:border-[#79845A]/40"
                  >
                    Edit Asset
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedAsset)}
                    className="rounded-lg border border-[#C65B50]/30 bg-[#C65B50]/10 px-3 py-2 text-xs font-medium text-[#C65B50] hover:bg-[#C65B50]/20"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-lg border border-[#344238] bg-[#202C24] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#344238] pb-3">
              <h2 className="text-lg font-semibold text-[#E7EBDD]">
                {editingAsset ? `Edit ${editingAsset.code}` : "Register New Asset"}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded p-1 text-[#A7B09F] hover:bg-white/10"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-lg border border-[#C65B50]/40 bg-[#C65B50]/10 px-3 py-2 text-xs text-[#C65B50]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#A7B09F]">
                    Asset Code
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="SNK-21"
                    className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#A7B09F]">
                    Asset Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={128}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Vajra APC-05"
                    className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-[#A7B09F]">Type</label>
                  <select
                    value={form.asset_type}
                    onChange={(e) => setForm({ ...form, asset_type: e.target.value })}
                    className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
                  >
                    {availableTypes.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#A7B09F]">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as AssetStatus })
                    }
                    className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
                  >
                    <option value="operational">Operational</option>
                    <option value="faulty">Faulty</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#A7B09F]">Unit</label>
                  <input
                    type="text"
                    required
                    value={form.unit_name}
                    onChange={(e) => setForm({ ...form, unit_name: e.target.value })}
                    className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs text-[#A7B09F]">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    min={-90}
                    max={90}
                    required
                    value={form.latitude}
                    onChange={(e) =>
                      setForm({ ...form, latitude: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 font-mono text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#A7B09F]">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    min={-180}
                    max={180}
                    required
                    value={form.longitude}
                    onChange={(e) =>
                      setForm({ ...form, longitude: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 font-mono text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#A7B09F]">
                    Heading (°)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={360}
                    value={form.heading}
                    onChange={(e) =>
                      setForm({ ...form, heading: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 font-mono text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#A7B09F]">
                    Speed (km/h)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={form.speed_kmh}
                    onChange={(e) =>
                      setForm({ ...form, speed_kmh: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2 font-mono text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-[#344238] pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-[#344238] px-4 py-2 text-sm text-[#A7B09F] hover:text-[#E7EBDD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#79845A] px-4 py-2 text-sm font-semibold text-[#101713] hover:bg-[#D6BA82] disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingAsset
                    ? "Save Changes"
                    : "Create Asset"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {qrAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-lg border border-[#344238] bg-[#202C24] p-6 text-center shadow-2xl">
            <h2 className="text-lg font-semibold text-[#E7EBDD]">
              Asset QR — {qrAsset.code}
            </h2>
            <p className="mt-1 text-xs text-[#A7B09F]">
              {qrAsset.name} • {qrAsset.unit_name}
            </p>
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for ${qrAsset.code}`}
                className="mx-auto mt-4 rounded-lg bg-white p-2"
              />
            ) : (
              <p className="py-10 text-xs text-[#A7B09F]">Generating QR...</p>
            )}
            <p className="mt-3 break-all rounded bg-[#101713] p-2 font-mono text-[10px] text-[#A7B09F]">
              {qrPayload}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {qrDataUrl && (
                <a
                  href={qrDataUrl}
                  download={`${qrAsset.code}-qr.png`}
                  className="rounded-lg bg-[#79845A] px-3 py-1.5 text-xs font-semibold text-[#101713]"
                >
                  Download PNG
                </a>
              )}
              <button
                type="button"
                onClick={() => setQrAsset(null)}
                className="rounded-lg border border-[#344238] px-3 py-1.5 text-xs text-[#A7B09F]"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-lg border border-[#344238] bg-[#202C24] p-6 shadow-2xl">
            <h2 className="text-lg font-semibold text-[#E7EBDD]">
              Confirm Asset Removal
            </h2>
            <p className="mt-2 text-sm text-[#A7B09F]">
              Are you sure you want to remove{" "}
              <span className="font-mono font-semibold text-[#79845A]">
                {deleteTarget.code}
              </span>{" "}
              ({deleteTarget.name})? Associated fault records will also be deleted.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#344238] px-4 py-2 text-sm text-[#A7B09F] hover:text-[#E7EBDD]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="rounded-lg bg-[#C65B50] px-4 py-2 text-sm font-semibold text-white hover:bg-[#DC2626] disabled:opacity-60"
              >
                {deleting ? "Removing..." : "Delete Asset"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
