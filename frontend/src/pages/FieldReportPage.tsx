import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Mic,
  MicOff,
  Pencil,
  QrCode,
  RefreshCw,
  Send,
  Wifi,
  WifiOff,
  Wrench,
} from "lucide-react";
import jsQR from "jsqr";
import { assetsApi, enterpriseApi, extractErrorMessage, intelligenceApi } from "../api/client";
import { db } from "../db/database";
import { compressImageFile, dataUrlToBlob } from "../utils/imageCompress";
import { StatusBadge } from "../components/StatusBadge";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import {
  cacheAssetsLocally,
  createFaultOfflineFirst,
  getCachedAssets,
  listLocalFaults,
  updateLocalFaultOffline,
} from "../db/faultRepository";
import { listAllOutboxOperations } from "../db/outboxRepository";
import type { LocalFault, LocalSyncStatus, OutboxOperation } from "../db/schema";
import {
  acceptServerState,
  retryOperation,
  retryWithLatestVersion,
} from "../sync/conflictResolver";
import type { Asset, FaultSeverity } from "../types";

const SEVERITIES: { value: FaultSeverity; label: string; hint: string }[] = [
  { value: "low", label: "Low", hint: "Minor issue, unit remains mission-capable" },
  { value: "medium", label: "Medium", hint: "Degraded performance, schedule repair" },
  { value: "high", label: "High", hint: "Major fault, immediate attention needed" },
  { value: "critical", label: "Critical", hint: "Unit immobilized or safety hazard" },
];

const SYNC_BADGE_STYLES: Record<LocalSyncStatus, string> = {
  PENDING: "border-[#D5A441]/40 bg-[#D5A441]/15 text-[#D5A441]",
  SYNCING: "border-[#79845A]/40 bg-[#79845A]/15 text-[#79845A]",
  SYNCED: "border-[#526B45]/40 bg-[#526B45]/15 text-[#526B45]",
  FAILED: "border-[#C65B50]/40 bg-[#C65B50]/15 text-[#C65B50]",
  CONFLICT: "border-orange-500/40 bg-orange-500/15 text-orange-400",
};

export const FieldReportPage: React.FC = () => {
  const { user } = useAuth();
  const {
    online,
    syncStats,
    isSyncing,
    pushToast,
    markFaultSeen,
    refreshSyncStats,
    triggerManualSync,
  } = useNotifications();

  const [assets, setAssets] = useState<Asset[]>([]);
  const assetsRef = useRef<Asset[]>([]);
  assetsRef.current = assets;
  const [loadingAssets, setLoadingAssets] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [assetId, setAssetId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<FaultSeverity>("medium");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    variant: "success" | "offline" | "warning";
    text: string;
  } | null>(null);

  const [localFaults, setLocalFaults] = useState<LocalFault[]>([]);
  const [outboxByLocalId, setOutboxByLocalId] = useState<
    Record<string, OutboxOperation>
  >({});
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editSeverity, setEditSeverity] = useState<FaultSeverity>("medium");

  // Optional QR code manual/paste lookup + live camera scanner
  const [qrInput, setQrInput] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerFacing, setScannerFacing] = useState<"environment" | "user">("environment");
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [scannerEngine, setScannerEngine] = useState<"BarcodeDetector" | "jsQR" | null>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const lastScannedRef = useRef<{ value: string; at: number }>({ value: "", at: 0 });

  // Optional voice-to-text state (Web Speech API)
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  // Optional offline-capable photo attachment
  const [pendingPhoto, setPendingPhoto] = useState<{
    dataUrl: string;
    contentType: string;
    sizeBytes: number;
    filename: string;
  } | null>(null);
  const [queuedPhotoCount, setQueuedPhotoCount] = useState(0);
  const [simNetworkDown, setSimNetworkDown] = useState(false);
  const [meshStatus, setMeshStatus] = useState<string>("Idle (BroadcastChannel ready)");
  const [photoSuggestion, setPhotoSuggestion] = useState<{
    suggested_title: string;
    suggested_severity: FaultSeverity;
    suggested_description: string;
  } | null>(null);
  const [suggestingPhoto, setSuggestingPhoto] = useState(false);
  const effectiveOnline = online && !simNetworkDown;

  const flushPhotoQueue = useCallback(async () => {
    if (!online) return;
    const photos = await db.photoQueue.where("status").equals("PENDING").toArray();
    for (const ph of photos) {
      let serverId = ph.fault_server_id;
      if (!serverId) {
        const lf = await db.faults.get(ph.fault_local_id);
        serverId = lf?.server_id ?? null;
      }
      if (!serverId) continue;
      try {
        await db.photoQueue.update(ph.photo_id, { fault_server_id: serverId, status: "SYNCING" });
        const blob = dataUrlToBlob(ph.data_url, ph.content_type);
        await enterpriseApi.uploadFaultPhoto(serverId, blob, ph.filename);
        await db.photoQueue.update(ph.photo_id, { status: "SYNCED", last_error: null });
      } catch (err) {
        await db.photoQueue.update(ph.photo_id, {
          status: "PENDING",
          last_error: extractErrorMessage(err, "Photo upload retry pending"),
        });
      }
    }
    const remaining = await db.photoQueue.where("status").equals("PENDING").count();
    setQueuedPhotoCount(remaining);
  }, [online]);

  const stopCameraScanner = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScannerOpen(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCameraScanner();
      recognitionRef.current?.stop();
    };
  }, [stopCameraScanner]);

  const applyDecodedQr = useCallback(
    (raw: string): boolean => {
      const trimmed = raw.trim();
      if (!trimmed) {
        pushToast({
          title: "Invalid QR Payload",
          message: "Empty QR payload.",
          variant: "warning",
        });
        return false;
      }
      let code = trimmed;
      let expectedId: number | null = null;
      if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        try {
          const parsed = JSON.parse(trimmed);
          if (
            !parsed ||
            typeof parsed !== "object" ||
            Array.isArray(parsed) ||
            typeof parsed.code !== "string" ||
            !parsed.code.trim()
          ) {
            pushToast({
              title: "Malformed QR Payload",
              message: "QR JSON must contain a valid asset 'code' field.",
              variant: "warning",
            });
            return false;
          }
          if ("v" in parsed && parsed.v !== 1) {
            pushToast({
              title: "Invalid QR Payload",
              message: "Unsupported QR payload version.",
              variant: "warning",
            });
            return false;
          }
          if (
            ("v" in parsed || "sig" in parsed) &&
            (typeof parsed.sig !== "string" || !parsed.sig.trim())
          ) {
            pushToast({
              title: "Invalid QR Payload",
              message: "Signed QR payload is missing a valid signature.",
              variant: "warning",
            });
            return false;
          }
          if ("id" in parsed) {
            if (typeof parsed.id !== "number" || !Number.isInteger(parsed.id) || parsed.id <= 0) {
              pushToast({
                title: "Malformed QR Payload",
                message: "QR JSON 'id' must be a positive integer.",
                variant: "warning",
              });
              return false;
            }
            expectedId = parsed.id;
          }
          code = parsed.code.trim();
        } catch {
          pushToast({
            title: "Malformed QR Payload",
            message: "Unable to parse QR JSON payload.",
            variant: "warning",
          });
          return false;
        }
      }
      const currentAssets = assetsRef.current;
      if (currentAssets.length === 0) {
        pushToast({
          title: "Assets Still Loading",
          message: "Asset list is still loading. Please hold QR steady for a moment.",
          variant: "info",
        });
        return false;
      }
      const found = currentAssets.find((a) => a.code.toLowerCase() === code.toLowerCase());
      if (found) {
        if (expectedId !== null && found.id !== expectedId) {
          pushToast({
            title: "Invalid QR Payload",
            message: `QR asset id mismatch for "${code}".`,
            variant: "warning",
          });
          return false;
        }
        setAssetId(String(found.id));
        setQrInput("");
        pushToast({
          title: "Asset Selected",
          message: `${found.code} — ${found.name}`,
          variant: "success",
        });
        return true;
      }
      pushToast({
        title: "Asset Not Found",
        message: `No asset matching "${code}"`,
        variant: "warning",
      });
      return false;
    },
    [pushToast]
  );

  const applyDecodedQrRef = useRef(applyDecodedQr);
  applyDecodedQrRef.current = applyDecodedQr;

  const handleQrApply = () => {
    applyDecodedQr(qrInput);
  };

  const startCameraScanner = async (
    facing: "environment" | "user" = scannerFacing,
    deviceId?: string
  ) => {
    setScannerError(null);
    lastScannedRef.current = { value: "", at: 0 };
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setScannerError("Camera API unavailable in this browser. Use manual code or QR paste below.");
      setScannerOpen(true);
      return;
    }
    try {
      stopCameraScanner();
      setScannerOpen(true);
      const idealConstraint: MediaTrackConstraints = {
        facingMode: { ideal: facing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: deviceId ? { deviceId: { exact: deviceId } } : idealConstraint,
        });
      } catch (constraintErr) {
        if (
          deviceId &&
          constraintErr instanceof DOMException &&
          constraintErr.name === "OverconstrainedError"
        ) {
          stream = await navigator.mediaDevices.getUserMedia({ video: idealConstraint });
        } else {
          throw constraintErr;
        }
      }
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (navigator.mediaDevices.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoDevices = devices.filter((d) => d.kind === "videoinput");
          setAvailableCameras(videoDevices);
          if (!deviceId && videoDevices.length > 0) {
            const activeTrack = stream.getVideoTracks()[0];
            const activeId = activeTrack?.getSettings?.().deviceId || videoDevices[0].deviceId;
            setSelectedCameraId(activeId);
          }
        } catch {
          // Device enumeration optional
        }
      }

      const BD = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }).BarcodeDetector;
      const detector = BD ? new BD({ formats: ["qr_code"] }) : null;
      setScannerEngine(detector ? "BarcodeDetector" : "jsQR");

      scanTimerRef.current = window.setInterval(async () => {
        const videoEl = videoRef.current;
        if (!videoEl || videoEl.readyState < 2) return;

        let value = "";
        if (detector) {
          try {
            const codes = await detector.detect(videoEl);
            value = codes[0]?.rawValue || "";
          } catch {
            // Fall through to jsQR canvas decode
          }
        }
        if (!value && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
          const canvas = canvasRef.current || document.createElement("canvas");
          canvasRef.current = canvas;
          canvas.width = videoEl.videoWidth;
          canvas.height = videoEl.videoHeight;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: "dontInvert",
            });
            if (decoded?.data) {
              value = decoded.data;
            }
          }
        }

        const now = Date.now();
        if (
          value &&
          (value !== lastScannedRef.current.value || now - lastScannedRef.current.at > 2500)
        ) {
          lastScannedRef.current = { value, at: now };
          if (applyDecodedQrRef.current(value)) {
            stopCameraScanner();
          }
        }
      }, 350);
    } catch (err) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      let msg = "Camera permission denied or no camera detected. Use manual code fallback.";
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        msg = "Camera permission denied. Allow camera access or use manual QR paste.";
      } else if (
        err instanceof DOMException &&
        (err.name === "NotFoundError" || err.name === "DevicesNotFoundError")
      ) {
        msg = "No camera hardware detected on this device. Use manual code or QR paste below.";
      }
      setScannerError(msg);
    }
  };

  const handleVoiceToggle = () => {
    setVoiceError(null);
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (e: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (e: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setVoiceError("Speech recognition unavailable in this browser. Use manual text input.");
      pushToast({
        title: "Voice Input Unavailable",
        message: "Browser does not support Web Speech API. Use text input instead.",
        variant: "info",
      });
      return;
    }
    try {
      const rec = new SR();
      rec.lang = voiceLang;
      rec.interimResults = false;
      rec.onresult = (event) => {
        const transcript = (event.results[0]?.[0]?.transcript || "").trim();
        if (transcript) {
          setDescription((prev) => (prev ? `${prev} ${transcript}` : transcript));
        } else {
          setVoiceError("Empty transcript received. Please try speaking again.");
        }
      };
      rec.onerror = (e) => {
        setVoiceError(`Voice recognition error: ${e?.error || "interrupted"}.`);
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setVoiceError("Unable to start microphone. Check browser permissions.");
      setListening(false);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPendingPhoto(compressed);
    } catch (err) {
      pushToast({
        title: "Photo Rejected",
        message: extractErrorMessage(err, "Invalid image"),
        variant: "error",
      });
    }
  };

  const loadLocalHistory = useCallback(async () => {
    try {
      const [faults, ops] = await Promise.all([
        listLocalFaults(),
        listAllOutboxOperations(),
      ]);
      setLocalFaults(faults);
      const map: Record<string, OutboxOperation> = {};
      for (const op of ops) {
        map[op.local_id] = op;
      }
      setOutboxByLocalId(map);
    } catch {
      // Ignore if IndexedDB unavailable
    }
  }, []);

  const fetchAssets = useCallback(async () => {
    if (!online) {
      const cached = await getCachedAssets();
      if (cached.length > 0) {
        setAssets(cached);
        setAssetId((prev) => prev || String(cached[0].id));
        setLoadError(null);
      } else {
        setLoadError("Offline mode: no cached asset list available yet.");
      }
      setLoadingAssets(false);
      return;
    }

    try {
      const data = await assetsApi.list();
      setAssets(data);
      await cacheAssetsLocally(data);
      setLoadError(null);
      if (data.length > 0) {
        setAssetId((prev) => prev || String(data[0].id));
      }
    } catch (err) {
      const cached = await getCachedAssets();
      if (cached.length > 0) {
        setAssets(cached);
        setAssetId((prev) => prev || String(cached[0].id));
        setLoadError(null);
      } else {
        setLoadError(extractErrorMessage(err, "Unable to load assigned assets"));
      }
    } finally {
      setLoadingAssets(false);
    }
  }, [online]);

  useEffect(() => {
    void fetchAssets();
    void loadLocalHistory();
  }, [fetchAssets, loadLocalHistory]);

  useEffect(() => {
    const handleSyncUpdated = () => {
      void loadLocalHistory();
    };
    window.addEventListener("sainik:sync-updated", handleSyncUpdated);
    return () =>
      window.removeEventListener("sainik:sync-updated", handleSyncUpdated);
  }, [loadLocalHistory]);

  // Multi-tab Offline Mesh Simulation via BroadcastChannel (NOT real LoRa/WebRTC)
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("sainik_os_mesh_sim_v1");
    ch.onmessage = async (ev) => {
      const msg = ev.data as {
        type?: string;
        faults?: LocalFault[];
        operations?: OutboxOperation[];
      };
      if (msg?.type !== "MESH_RELAY" || !Array.isArray(msg.operations)) return;
      let imported = 0;
      await db.transaction("rw", db.faults, db.outbox, async () => {
        for (const op of msg.operations || []) {
          const exists = await db.outbox.get(op.op_id);
          if (!exists) {
            await db.outbox.put({ ...op, status: "PENDING" });
            imported += 1;
          }
        }
        for (const f of msg.faults || []) {
          const fExists = await db.faults.get(f.local_id);
          if (!fExists) {
            await db.faults.put({ ...f, sync_status: "PENDING" });
          }
        }
      });
      if (imported > 0) {
        setMeshStatus(`Received ${imported} queued op(s) from peer tab`);
        await Promise.all([loadLocalHistory(), refreshSyncStats()]);
        if (effectiveOnline) {
          await triggerManualSync();
          await loadLocalHistory();
        }
      }
    };
    return () => ch.close();
  }, [effectiveOnline, loadLocalHistory, refreshSyncStats, triggerManualSync]);

  const handleMeshBroadcast = async () => {
    if (typeof BroadcastChannel === "undefined") {
      setMeshStatus("BroadcastChannel unsupported in this browser");
      return;
    }
    const pendingOps = await db.outbox.where("status").equals("PENDING").toArray();
    if (pendingOps.length === 0) {
      setMeshStatus("No PENDING operations to relay");
      return;
    }
    const localIds = pendingOps.map((o) => o.local_id);
    const faultsToRelay = (
      await Promise.all(localIds.map((id) => db.faults.get(id)))
    ).filter((f): f is LocalFault => Boolean(f));
    const ch = new BroadcastChannel("sainik_os_mesh_sim_v1");
    ch.postMessage({ type: "MESH_RELAY", operations: pendingOps, faults: faultsToRelay });
    ch.close();
    setMeshStatus(`Broadcasted ${pendingOps.length} op(s) to peer tabs`);
  };

  const selectedAsset = assets.find((a) => String(a.id) === assetId) || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetId || submitting) return;

    setSubmitError(null);
    setStatusNotice(null);
    setSubmitting(true);
    try {
      const { fault } = await createFaultOfflineFirst({
        asset_id: Number(assetId),
        asset_code: selectedAsset?.code,
        asset_name: selectedAsset?.name,
        base_version: selectedAsset?.version ?? null,
        title,
        description,
        severity,
      });

      if (pendingPhoto) {
        await db.photoQueue.add({
          photo_id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fault_local_id: fault.local_id,
          fault_server_id: null,
          filename: pendingPhoto.filename,
          content_type: pendingPhoto.contentType,
          data_url: pendingPhoto.dataUrl,
          size_bytes: pendingPhoto.sizeBytes,
          status: "PENDING",
          last_error: null,
          created_at: new Date().toISOString(),
        });
        setPendingPhoto(null);
        setQueuedPhotoCount(await db.photoQueue.where("status").equals("PENDING").count());
      }

      setTitle("");
      setDescription("");
      setSeverity("medium");
      await Promise.all([loadLocalHistory(), refreshSyncStats()]);

      if (!effectiveOnline) {
        setStatusNotice({
          variant: "offline",
          text: `Saved Offline — Pending Sync (Saved locally (PENDING)) for ${fault.asset_code || `Asset #${fault.asset_id}`}. Queued in IndexedDB and will sync automatically when connectivity returns.`,
        });
        pushToast({
          title: "Saved Offline — Pending Sync",
          message: `${fault.title} queued in IndexedDB outbox.`,
          variant: "warning",
        });
        return;
      }

      const report = await triggerManualSync();
      report.syncedServerIds.forEach((id) => markFaultSeen(id));
      await flushPhotoQueue();
      await loadLocalHistory();

      if (report.accepted > 0 || report.duplicates > 0) {
        setStatusNotice({
          variant: "success",
          text: `Report synchronized to Command Operations (Server ID #${report.syncedServerIds[0] ?? "confirmed"}).`,
        });
        pushToast({
          title: `Fault Synced (${fault.asset_code || "Asset"})`,
          message: `${fault.title} confirmed by Command server.`,
          variant: "success",
        });
      } else if (report.conflicts > 0) {
        setStatusNotice({
          variant: "warning",
          text: "Asset version conflict detected. Review conflict details below before retrying.",
        });
      } else {
        setStatusNotice({
          variant: "warning",
          text: "Saved locally in outbox. Automatic retry scheduled.",
        });
      }
    } catch (err) {
      const msg = extractErrorMessage(err, "Failed to save fault report locally");
      setSubmitError(msg);
      pushToast({
        title: "Save Failed",
        message: msg,
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSync = async () => {
    const report = await triggerManualSync();
    await loadLocalHistory();
    if (report.skipped) {
      pushToast({
        title: "Sync Skipped",
        message:
          report.reason === "offline"
            ? "Device is offline. Queued reports remain safe locally."
            : "Sign in required to synchronize.",
        variant: "warning",
      });
      return;
    }
    pushToast({
      title: "Synchronization Complete",
      message: `Synced ${report.accepted + report.duplicates}, conflicts ${report.conflicts}, failed ${report.failed}.`,
      variant: report.failed > 0 || report.conflicts > 0 ? "warning" : "success",
    });
  };

  const handleRetryOp = async (op: OutboxOperation, useServerVersion = false) => {
    if (useServerVersion) {
      await retryWithLatestVersion(op);
    } else {
      await retryOperation(op);
    }
    await Promise.all([loadLocalHistory(), refreshSyncStats()]);
    if (online) {
      await triggerManualSync();
      await loadLocalHistory();
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header + Network / Sync Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#E7EBDD] sm:text-2xl">
            Technician Field Reporting
          </h1>
          <p className="mt-0.5 text-sm text-[#A7B09F]">
            Offline-first fault reporting with atomic IndexedDB outbox sync
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              online
                ? "border-[#526B45]/40 bg-[#526B45]/15 text-[#526B45]"
                : "border-[#D5A441]/40 bg-[#D5A441]/15 text-[#D5A441]"
            }`}
          >
            {online ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            {online ? "ONLINE" : "OFFLINE"}
          </span>

          <div className="hidden items-center gap-1.5 rounded-lg border border-[#344238] bg-[#202C24] px-3 py-1 text-xs text-[#A7B09F] sm:flex">
            <Wrench className="h-3.5 w-3.5 text-[#79845A]" />
            <span>{user?.full_name}</span>
          </div>
        </div>
      </div>

      {/* Sync Status Strip */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#344238] bg-[#202C24] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="rounded-md bg-[#101713] px-2.5 py-1 font-mono text-[#D5A441]">
            Pending: {syncStats.pending}
          </span>
          {syncStats.failed > 0 && (
            <span className="rounded-md bg-[#101713] px-2.5 py-1 font-mono text-[#C65B50]">
              Failed: {syncStats.failed}
            </span>
          )}
          {syncStats.conflict > 0 && (
            <span className="rounded-md bg-[#101713] px-2.5 py-1 font-mono text-orange-400">
              Conflicts: {syncStats.conflict}
            </span>
          )}
          <span className="flex items-center gap-1 text-[#A7B09F]">
            <Clock className="h-3.5 w-3.5" />
            {syncStats.lastSuccessAt
              ? `Last sync: ${new Date(syncStats.lastSuccessAt).toLocaleTimeString()}`
              : "Not synced yet"}
          </span>
        </div>

        <button
          type="button"
          disabled={!effectiveOnline || isSyncing}
          onClick={handleManualSync}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#79845A]/40 bg-[#79845A]/10 px-3 py-1.5 text-xs font-semibold text-[#79845A] transition hover:bg-[#79845A]/20 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
          {isSyncing ? "Syncing..." : "Sync Now"}
        </button>
      </div>

      {/* Offline Mesh Simulation (BroadcastChannel Demo Only) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#344238] bg-[#19231D] px-4 py-2.5 text-xs">
        <div>
          <span className="font-semibold text-[#79845A]">
            Offline Mesh Simulation (BroadcastChannel Multi-Tab Demo — Not Real LoRa)
          </span>
          <p className="text-[11px] text-[#A7B09F]">Status: {meshStatus}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSimNetworkDown((v) => !v)}
            className={`rounded border px-2.5 py-1 font-medium ${
              simNetworkDown
                ? "border-[#C65B50] bg-[#C65B50]/20 text-[#C65B50]"
                : "border-[#344238] bg-[#202C24] text-[#E7EBDD]"
            }`}
          >
            {simNetworkDown ? "Network Down (Demo: ON)" : "Network Down (Demo)"}
          </button>
          <button
            type="button"
            onClick={handleMeshBroadcast}
            className="rounded border border-[#79845A]/50 bg-[#526B45]/25 px-2.5 py-1 font-medium text-[#E7EBDD] hover:bg-[#526B45]/40"
          >
            Broadcast Pending Outbox
          </button>
        </div>
      </div>

      {loadError && (
        <div className="rounded-lg border border-[#C65B50]/40 bg-[#C65B50]/10 p-4 text-sm text-[#C65B50]">
          {loadError}
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-lg border p-4 text-sm ${
            statusNotice.variant === "success"
              ? "border-[#526B45]/40 bg-[#526B45]/10 text-[#526B45]"
              : statusNotice.variant === "offline"
              ? "border-[#D5A441]/40 bg-[#D5A441]/10 text-[#D5A441]"
              : "border-orange-500/40 bg-orange-500/10 text-orange-400"
          }`}
        >
          {statusNotice.variant === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          )}
          <span>{statusNotice.text}</span>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-[#C65B50]/40 bg-[#C65B50]/10 p-4 text-sm text-[#C65B50]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Fault Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-lg border border-[#344238] bg-[#202C24] p-5 sm:p-6"
      >
        <div>
          <label
            htmlFor="field-asset"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A7B09F]"
          >
            Select Asset
          </label>
          {loadingAssets ? (
            <div className="rounded-lg border border-[#344238] bg-[#101713] px-3 py-3 text-sm text-[#A7B09F]">
              Loading permitted assets...
            </div>
          ) : (
            <select
              id="field-asset"
              required
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-3 text-sm text-[#E7EBDD] focus:border-[#79845A] focus:outline-none"
            >
              {assets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.code} — {asset.name} ({asset.status})
                </option>
              ))}
            </select>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Scan/paste QR payload or enter code (e.g. SNK-04)"
              aria-label="Asset QR or code lookup"
              className="min-w-[180px] flex-1 rounded-lg border border-[#344238] bg-[#101713] px-3 py-1.5 text-xs text-[#E7EBDD] placeholder-[#A7B09F]/50"
            />
            <button
              type="button"
              onClick={handleQrApply}
              className="inline-flex items-center gap-1 rounded-lg border border-[#344238] bg-[#101713] px-3 py-1.5 text-xs text-[#79845A] hover:border-[#79845A]/40"
            >
              <QrCode className="h-3.5 w-3.5" />
              Select
            </button>
            <button
              type="button"
              onClick={() => (scannerOpen ? stopCameraScanner() : void startCameraScanner())}
              className="inline-flex items-center gap-1 rounded-lg border border-[#344238] bg-[#101713] px-3 py-1.5 text-xs text-[#E7EBDD] hover:border-[#79845A]/40"
            >
              <Camera className="h-3.5 w-3.5 text-[#79845A]" />
              {scannerOpen ? "Stop Camera" : "Scan QR"}
            </button>
          </div>
          {scannerOpen && (
            <div className="mt-2 rounded-lg border border-[#344238] bg-[#101713] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#79845A]">
                  Live QR Camera Scanner {scannerEngine ? `(${scannerEngine})` : ""}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {availableCameras.length > 1 && (
                    <select
                      aria-label="Select camera"
                      value={selectedCameraId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedCameraId(nextId);
                        void startCameraScanner(scannerFacing, nextId);
                      }}
                      className="rounded border border-[#344238] bg-[#19231D] px-2 py-0.5 text-[10px] text-[#E7EBDD]"
                    >
                      {availableCameras.map((cam, idx) => (
                        <option key={cam.deviceId || idx} value={cam.deviceId}>
                          {cam.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const next = scannerFacing === "environment" ? "user" : "environment";
                      setScannerFacing(next);
                      void startCameraScanner(next);
                    }}
                    className="rounded border border-[#344238] px-2 py-0.5 text-[10px] text-[#A7B09F]"
                  >
                    Switch Camera
                  </button>
                  <button
                    type="button"
                    onClick={stopCameraScanner}
                    className="rounded border border-[#344238] px-2 py-0.5 text-[10px] text-[#C65B50]"
                  >
                    Close
                  </button>
                </div>
              </div>
              <video
                ref={videoRef}
                muted
                playsInline
                className="max-h-56 w-full rounded bg-black object-cover"
              />
              {scannerError && (
                <p className="mt-2 text-xs text-[#D5A441]">{scannerError}</p>
              )}
            </div>
          )}
          {selectedAsset && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-[#101713]/70 px-3 py-2 text-xs">
              <span className="text-[#A7B09F]">
                {selectedAsset.asset_type} • {selectedAsset.unit_name} (v
                {selectedAsset.version ?? 1})
              </span>
              <StatusBadge value={selectedAsset.status} />
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="fault-title"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[#A7B09F]"
          >
            Fault Title
          </label>
          <input
            id="fault-title"
            type="text"
            required
            minLength={3}
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Coolant Temperature Spike"
            className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-3 text-sm text-[#E7EBDD] placeholder-[#A7B09F]/50 focus:border-[#79845A] focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-[#A7B09F]">
            Severity Level
          </label>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {SEVERITIES.map((item) => {
              const active = severity === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setSeverity(item.value)}
                  className={`rounded-lg border px-3 py-2.5 text-left transition ${
                    active
                      ? "border-[#79845A] bg-[#79845A]/15 text-[#E7EBDD]"
                      : "border-[#344238] bg-[#101713] text-[#A7B09F] hover:border-white/25"
                  }`}
                >
                  <p className="text-xs font-semibold uppercase">{item.label}</p>
                  <p className="mt-0.5 line-clamp-2 text-[10px] opacity-80">
                    {item.hint}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="fault-description"
              className="block text-xs font-medium uppercase tracking-wider text-[#A7B09F]"
            >
              Diagnostic Description
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value as "en-IN" | "hi-IN")}
                aria-label="Voice language"
                className="rounded border border-[#344238] bg-[#101713] px-2 py-0.5 text-[10px] text-[#A7B09F]"
              >
                <option value="en-IN">English (IN)</option>
                <option value="hi-IN">Hinglish / Hindi</option>
              </select>
              <button
                type="button"
                onClick={handleVoiceToggle}
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium ${
                  listening
                    ? "border-[#C65B50]/40 bg-[#C65B50]/15 text-[#C65B50]"
                    : "border-[#344238] bg-[#101713] text-[#79845A]"
                }`}
              >
                {listening ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                {listening ? "Listening..." : "Voice"}
              </button>
            </div>
          </div>
          <textarea
            id="fault-description"
            required
            minLength={3}
            maxLength={2000}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe observed symptoms, fault codes, or required replacement parts..."
            className="w-full rounded-lg border border-[#344238] bg-[#101713] px-3 py-2.5 text-sm text-[#E7EBDD] placeholder-[#A7B09F]/50 focus:border-[#79845A] focus:outline-none"
          />
          {voiceError && (
            <p className="mt-1.5 text-xs text-[#D5A441]">{voiceError}</p>
          )}
        </div>

        {/* Optional Photo Attachment (Offline-Capable Queue) */}
        <div className="rounded-lg border border-[#344238] bg-[#101713]/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#79845A]">
              <Camera className="h-3.5 w-3.5" />
              <span>Attach Photo (Optional, JPEG/PNG/WebP, max 5MB)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoSelect}
                className="sr-only"
              />
            </label>
            {queuedPhotoCount > 0 && (
              <span className="font-mono text-[10px] text-[#D5A441]">
                {queuedPhotoCount} photo(s) queued
              </span>
            )}
          </div>
          {pendingPhoto && (
            <div className="mt-2 space-y-2">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#A7B09F]">
                <img
                  src={pendingPhoto.dataUrl}
                  alt="Fault attachment preview"
                  className="h-12 w-12 rounded object-cover"
                />
                <span className="truncate">{pendingPhoto.filename}</span>
                {effectiveOnline && (
                  <button
                    type="button"
                    disabled={suggestingPhoto}
                    onClick={async () => {
                      setSuggestingPhoto(true);
                      try {
                        const blob = dataUrlToBlob(
                          pendingPhoto.dataUrl,
                          pendingPhoto.contentType
                        );
                        const s = await intelligenceApi.suggestFaultFromPhoto(
                          blob,
                          pendingPhoto.filename
                        );
                        setPhotoSuggestion(s);
                      } finally {
                        setSuggestingPhoto(false);
                      }
                    }}
                    className="rounded border border-[#79845A]/50 bg-[#526B45]/20 px-2.5 py-1 text-[11px] font-medium text-[#E7EBDD]"
                  >
                    {suggestingPhoto ? "Analyzing..." : "Suggest Fault (Advisory)"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPendingPhoto(null);
                    setPhotoSuggestion(null);
                  }}
                  className="text-[#C65B50] hover:underline"
                >
                  Remove
                </button>
              </div>
              {photoSuggestion && (
                <div className="rounded border border-[#D5A441]/40 bg-[#101713] p-3 text-xs">
                  <p className="font-semibold text-[#D5A441]">
                    Advisory Photo Suggestion (Technician Approval Required)
                  </p>
                  <p className="mt-1 text-[#E7EBDD]">
                    <strong>Title:</strong> {photoSuggestion.suggested_title} (
                    {photoSuggestion.suggested_severity})
                  </p>
                  <p className="mt-0.5 text-[#A7B09F]">
                    {photoSuggestion.suggested_description}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTitle(photoSuggestion.suggested_title);
                        setSeverity(photoSuggestion.suggested_severity);
                        setDescription(photoSuggestion.suggested_description);
                        setPhotoSuggestion(null);
                      }}
                      className="rounded bg-[#526B45] px-2.5 py-1 text-[11px] font-semibold text-[#E7EBDD]"
                    >
                      Approve &amp; Fill Form
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoSuggestion(null)}
                      className="rounded border border-[#344238] px-2.5 py-1 text-[11px] text-[#A7B09F]"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting || loadingAssets || !assetId}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#79845A] px-4 py-3 text-sm font-semibold text-[#101713] transition hover:bg-[#D6BA82] disabled:opacity-60"
        >
          <Send className="h-4 w-4" />
          {submitting
            ? "Saving Locally..."
            : effectiveOnline
            ? "Submit & Sync Fault Report"
            : "Save Fault Report Offline"}
        </button>
      </form>

      {/* Local Report History */}
      <div className="rounded-lg border border-[#344238] bg-[#202C24] p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#79845A]">
            Local Report History &amp; Outbox
          </h2>
          <span className="font-mono text-xs text-[#A7B09F]">
            {localFaults.length} stored
          </span>
        </div>

        {localFaults.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#A7B09F]">
            No local reports recorded on this device yet.
          </p>
        ) : (
          <div className="space-y-3">
            {localFaults.map((lf) => {
              const op = outboxByLocalId[lf.local_id];
              const conflict = op?.conflict_info;
              return (
                <div
                  key={lf.local_id}
                  className="rounded-lg border border-[#344238] bg-[#101713]/70 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#79845A]">
                          {lf.asset_code || `Asset #${lf.asset_id}`}
                        </span>
                        <span className="text-sm font-medium text-[#E7EBDD]">
                          {lf.title}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#A7B09F]">
                        {new Date(lf.created_at).toLocaleString()}
                        {lf.server_id ? ` • Server #${lf.server_id}` : ""}
                        {op ? ` • op: ${op.op_id.slice(0, 8)}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <StatusBadge value={lf.severity} />
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                          SYNC_BADGE_STYLES[lf.sync_status]
                        }`}
                      >
                        {lf.sync_status}
                      </span>
                      {lf.sync_status === "PENDING" && (
                        <span className="text-[11px] font-medium text-[#D5A441]">
                          Saved Offline — Pending Sync
                        </span>
                      )}
                    </div>
                  </div>

                  {editingLocalId === lf.local_id ? (
                    <div className="mt-3 space-y-2 rounded-lg border border-[#344238] bg-[#202C24] p-3">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Fault title"
                        className="w-full rounded border border-[#344238] bg-[#101713] px-2.5 py-1.5 text-xs text-[#E7EBDD]"
                      />
                      <textarea
                        rows={2}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Fault description"
                        className="w-full rounded border border-[#344238] bg-[#101713] px-2.5 py-1.5 text-xs text-[#E7EBDD]"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={editSeverity}
                          onChange={(e) => setEditSeverity(e.target.value as FaultSeverity)}
                          className="rounded border border-[#344238] bg-[#101713] px-2.5 py-1 text-xs text-[#E7EBDD]"
                        >
                          {SEVERITIES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!editTitle.trim() || !editDescription.trim()) return;
                              await updateLocalFaultOffline(lf.local_id, {
                                title: editTitle,
                                description: editDescription,
                                severity: editSeverity,
                              });
                              setEditingLocalId(null);
                              await loadLocalHistory();
                              pushToast({
                                title: "Offline Report Updated",
                                message: "Updated local fault in IndexedDB.",
                                variant: "success",
                              });
                            }}
                            className="rounded bg-[#79845A] px-3 py-1 text-xs font-semibold text-[#101713]"
                          >
                            Save Changes
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingLocalId(null)}
                            className="rounded border border-[#344238] px-3 py-1 text-xs text-[#A7B09F]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    lf.description && (
                      <p className="mt-2 text-xs text-[#A7B09F]">{lf.description}</p>
                    )
                  )}

                  {(lf.sync_status === "PENDING" || lf.sync_status === "FAILED") &&
                    editingLocalId !== lf.local_id && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLocalId(lf.local_id);
                            setEditTitle(lf.title);
                            setEditDescription(lf.description);
                            setEditSeverity(lf.severity);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#344238] bg-[#202C24] px-2.5 py-1 text-[11px] font-medium text-[#A7B09F] hover:text-[#E7EBDD]"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit Unsynced Report
                        </button>
                      </div>
                    )}

                  {lf.last_sync_error && (
                    <p className="mt-2 text-xs text-[#C65B50]">
                      {lf.last_sync_error}
                    </p>
                  )}

                  {conflict && (
                    <div className="mt-3 rounded-lg border border-orange-500/30 bg-orange-500/10 p-3 text-xs text-orange-200">
                      <p className="font-semibold">
                        Version Conflict (Local v{conflict.local_version ?? "?"} vs
                        Server v{conflict.server_version})
                      </p>
                      <p className="mt-1">{conflict.reason}</p>
                      <p className="mt-1 text-orange-300/90">
                        Suggested action: {conflict.suggested_action}
                      </p>
                    </div>
                  )}

                  {op && (lf.sync_status === "FAILED" || lf.sync_status === "CONFLICT") && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {lf.sync_status === "CONFLICT" && conflict ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRetryOp(op, true)}
                            className="rounded-lg border border-[#79845A]/40 bg-[#79845A]/15 px-3 py-1.5 text-xs font-medium text-[#79845A] hover:bg-[#79845A]/25"
                          >
                            Retry with Server v{conflict.server_version}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await acceptServerState(op);
                              await Promise.all([loadLocalHistory(), refreshSyncStats()]);
                            }}
                            className="rounded-lg border border-[#344238] bg-[#202C24] px-3 py-1.5 text-xs font-medium text-[#A7B09F] hover:text-[#E7EBDD]"
                          >
                            Accept Server State
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRetryOp(op, false)}
                          className="rounded-lg border border-[#79845A]/40 bg-[#79845A]/15 px-3 py-1.5 text-xs font-medium text-[#79845A] hover:bg-[#79845A]/25"
                        >
                          Retry Now
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
