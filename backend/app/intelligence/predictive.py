from datetime import datetime, timedelta, timezone
from pathlib import Path
import threading
import time
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.models import Asset, Fault, MaintenanceRecord

_MODEL_PATH = Path(__file__).resolve().parents[2] / "ml" / "model.joblib"
_LOADED_ARTIFACT: dict[str, Any] | None = None
_CACHED_RF_IMPORTANCES: dict[str, float] | None = None
_MODEL_LOCK = threading.Lock()

# Short-lived TTL cache for top-risky list (invalidated on asset/fault/maintenance writes)
_RISK_TOP_CACHE: dict[tuple[int, frozenset[str] | None], tuple[float, list[dict[str, Any]]]] = {}
_RISK_CACHE_TTL_SEC = 15.0

FEATURE_LABELS = {
    "faults_last_90d": "Recent faults (90d)",
    "days_since_service": "Days since last service",
    "running_hours": "Cumulative running hours",
    "age_years": "Asset service age (years)",
    "temperature": "Operating temperature (°C)",
    "load": "Operational load factor",
}

_BASELINES = {
    "faults_last_90d": (1.0, 4.0),
    "days_since_service": (45.0, 135.0),
    "running_hours": (1500.0, 3300.0),
    "age_years": (4.0, 10.0),
    "temperature": (30.0, 22.0),
    "load": (0.5, 0.5),
}


def invalidate_risk_cache() -> None:
    _RISK_TOP_CACHE.clear()


def load_risk_model() -> dict[str, Any] | None:
    """Lazy-load trained RandomForest model once in a thread-safe manner."""
    global _LOADED_ARTIFACT, _CACHED_RF_IMPORTANCES
    if _LOADED_ARTIFACT is not None:
        return _LOADED_ARTIFACT
    with _MODEL_LOCK:
        if _LOADED_ARTIFACT is not None:
            return _LOADED_ARTIFACT
        if not _MODEL_PATH.exists():
            try:
                from ml.train import train_model

                train_model(model_path=_MODEL_PATH)
            except Exception:
                return None
        try:
            _LOADED_ARTIFACT = joblib.load(_MODEL_PATH)
            _CACHED_RF_IMPORTANCES = _extract_rf_importances(_LOADED_ARTIFACT)
        except Exception:
            _LOADED_ARTIFACT = None
            _CACHED_RF_IMPORTANCES = {}
    return _LOADED_ARTIFACT


def _extract_rf_importances(artifact: dict[str, Any] | None) -> dict[str, float]:
    rf_importances: dict[str, float] = {}
    if artifact and "pipeline" in artifact:
        try:
            prep = artifact["pipeline"].named_steps["prep"]
            rf = artifact["pipeline"].named_steps["rf"]
            names = list(prep.get_feature_names_out())
            imps = list(rf.feature_importances_)
            for n, imp in zip(names, imps):
                clean = n.split("__", 1)[-1]
                rf_importances[clean] = float(imp)
        except Exception:
            return {}
    return rf_importances


def _build_features_from_stats(
    asset: Asset,
    open_faults: int,
    faults_90d: int,
    last_completed_at: datetime | None,
    now: datetime,
) -> dict[str, Any]:
    if last_completed_at is not None:
        comp = (
            last_completed_at
            if last_completed_at.tzinfo
            else last_completed_at.replace(tzinfo=timezone.utc)
        )
        days_since_service = max(1, (now - comp).days)
    else:
        days_since_service = 35 + ((asset.id * 17) % 110)

    age_years = round(1.5 + ((asset.id * 1.3) % 10.5), 1)
    running_hours = 450 + ((asset.id * 275) % 3600) + open_faults * 320
    terrain = ["desert", "mountain", "plains", "coastal"][asset.id % 4]
    temperature = round(34.0 + ((asset.id * 2.1) % 14.0), 1)
    load = round(min(0.98, 0.45 + (0.12 * open_faults) + ((asset.id % 5) * 0.08)), 2)
    if asset.status == "faulty":
        faults_90d = max(faults_90d, 2)
        days_since_service = max(days_since_service, 95)

    return {
        "asset_type": asset.asset_type,
        "age_years": age_years,
        "running_hours": running_hours,
        "days_since_service": days_since_service,
        "faults_last_90d": faults_90d,
        "terrain": terrain,
        "temperature": temperature,
        "load": load,
    }


def derive_features_batch(db: Session, assets: list[Asset]) -> dict[int, dict[str, Any]]:
    """Derive features for all given assets in 2 aggregated SQL queries (eliminates N+1)."""
    if not assets:
        return {}
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=90)
    asset_ids = [a.id for a in assets]

    fault_rows = (
        db.query(
            Fault.asset_id,
            func.sum(case((Fault.status != "resolved", 1), else_=0)).label("open_cnt"),
            func.sum(case((Fault.created_at >= cutoff, 1), else_=0)).label("recent_cnt"),
        )
        .filter(Fault.asset_id.in_(asset_ids))
        .group_by(Fault.asset_id)
        .all()
    )
    fault_map = {
        row.asset_id: (int(row.open_cnt or 0), int(row.recent_cnt or 0))
        for row in fault_rows
    }

    maint_rows = (
        db.query(
            MaintenanceRecord.asset_id,
            func.max(MaintenanceRecord.completed_at).label("last_comp"),
        )
        .filter(
            MaintenanceRecord.asset_id.in_(asset_ids),
            MaintenanceRecord.status == "completed",
        )
        .group_by(MaintenanceRecord.asset_id)
        .all()
    )
    maint_map = {row.asset_id: row.last_comp for row in maint_rows}

    result: dict[int, dict[str, Any]] = {}
    for asset in assets:
        open_cnt, recent_cnt = fault_map.get(asset.id, (0, 0))
        last_comp = maint_map.get(asset.id)
        result[asset.id] = _build_features_from_stats(
            asset, open_cnt, recent_cnt, last_comp, now
        )
    return result


def _derive_asset_features(db: Session, asset: Asset) -> dict[str, Any]:
    return derive_features_batch(db, [asset])[asset.id]


def _explain_top_reasons(
    rf_importances: dict[str, float], features: dict[str, Any], prob: float
) -> list[dict[str, Any]]:
    contributions: list[tuple[str, float, Any]] = []
    for key, (base, scale) in _BASELINES.items():
        val = float(features[key])
        norm_delta = max(0.05, (val - base) / scale)
        weight = rf_importances.get(key, 0.14)
        impact = round(weight * norm_delta * max(prob, 0.2), 4)
        contributions.append((key, impact, features[key]))

    contributions.sort(key=lambda x: x[1], reverse=True)
    return [
        {
            "feature": key,
            "label": FEATURE_LABELS.get(key, key),
            "value": val,
            "impact": impact,
        }
        for key, impact, val in contributions[:3]
    ]


def _score_assets_batch(
    assets: list[Asset], features_by_id: dict[int, dict[str, Any]]
) -> list[dict[str, Any]]:
    if not assets:
        return []
    artifact = load_risk_model()
    rf_importances = _CACHED_RF_IMPORTANCES or {}
    feature_rows = [features_by_id[a.id] for a in assets]

    if artifact and "pipeline" in artifact:
        df = pd.DataFrame(feature_rows)
        probs = [float(p) for p in artifact["pipeline"].predict_proba(df)[:, 1]]
    else:
        probs = [
            min(
                0.95,
                max(
                    0.08,
                    0.15
                    + 0.16 * f["faults_last_90d"]
                    + 0.002 * f["days_since_service"],
                ),
            )
            for f in feature_rows
        ]

    results: list[dict[str, Any]] = []
    for asset, features, raw_prob in zip(assets, feature_rows, probs):
        prob = raw_prob
        if asset.status == "faulty":
            prob = max(prob, 0.72)
        elif asset.status == "maintenance":
            prob = max(prob, 0.45)

        prob = round(float(np.clip(prob, 0.01, 0.99)), 4)
        if prob >= 0.65:
            level = "HIGH"
        elif prob >= 0.35:
            level = "MEDIUM"
        else:
            level = "LOW"

        est_days = max(2, int(round((1.0 - prob) * 90)))
        reasons = _explain_top_reasons(rf_importances, features, prob)
        results.append(
            {
                "asset_id": asset.id,
                "asset_code": asset.code,
                "asset_name": asset.name,
                "asset_type": asset.asset_type,
                "status": asset.status,
                "risk_probability": prob,
                "risk_level": level,
                "estimated_days_to_failure": est_days,
                "top_reasons": reasons,
                "features": features,
                "is_synthetic_demo": True,
                "demo_notice": "Synthetic/Demo ML prediction (educational prototype only)",
            }
        )
    return results


def predict_asset_risk(db: Session, asset: Asset) -> dict[str, Any]:
    features_by_id = derive_features_batch(db, [asset])
    return _score_assets_batch([asset], features_by_id)[0]


def list_top_risky_assets(
    db: Session, limit: int = 5, allowed_units: set[str] | None = None
) -> list[dict[str, Any]]:
    cache_key = (limit, frozenset(allowed_units) if allowed_units is not None else None)
    now_ts = time.monotonic()
    cached = _RISK_TOP_CACHE.get(cache_key)
    if cached is not None and (now_ts - cached[0]) < _RISK_CACHE_TTL_SEC:
        return cached[1]

    q = db.query(Asset)
    if allowed_units is not None:
        q = q.filter(Asset.unit_name.in_(allowed_units))
    assets = q.all()
    features_by_id = derive_features_batch(db, assets)
    scored = _score_assets_batch(assets, features_by_id)
    scored.sort(key=lambda r: r["risk_probability"], reverse=True)
    top = scored[:limit]
    _RISK_TOP_CACHE[cache_key] = (now_ts, top)
    return top
