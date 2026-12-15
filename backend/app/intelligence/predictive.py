from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.models import Asset, Fault, MaintenanceRecord

_MODEL_PATH = Path(__file__).resolve().parents[2] / "ml" / "model.joblib"
_LOADED_ARTIFACT: dict[str, Any] | None = None

FEATURE_LABELS = {
    "faults_last_90d": "Recent faults (90d)",
    "days_since_service": "Days since last service",
    "running_hours": "Cumulative running hours",
    "age_years": "Asset service age (years)",
    "temperature": "Operating temperature (°C)",
    "load": "Operational load factor",
}


def load_risk_model() -> dict[str, Any] | None:
    """Load trained RandomForest model once at startup (auto-train if missing)."""
    global _LOADED_ARTIFACT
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
    except Exception:
        _LOADED_ARTIFACT = None
    return _LOADED_ARTIFACT


def _derive_asset_features(db: Session, asset: Asset) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=90)
    faults = db.query(Fault).filter(Fault.asset_id == asset.id).all()
    faults_90d = 0
    open_faults = 0
    for f in faults:
        if f.status != "resolved":
            open_faults += 1
        created = f.created_at if f.created_at.tzinfo else f.created_at.replace(tzinfo=timezone.utc)
        if created >= cutoff:
            faults_90d += 1

    last_maint = (
        db.query(MaintenanceRecord)
        .filter(MaintenanceRecord.asset_id == asset.id, MaintenanceRecord.status == "completed")
        .order_by(MaintenanceRecord.completed_at.desc())
        .first()
    )
    if last_maint and last_maint.completed_at:
        comp = (
            last_maint.completed_at
            if last_maint.completed_at.tzinfo
            else last_maint.completed_at.replace(tzinfo=timezone.utc)
        )
        days_since_service = max(1, (now - comp).days)
    else:
        days_since_service = 35 + ((asset.id * 17) % 110)

    # Deterministic synthetic/demo operational telemetry derived from asset attributes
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


def _explain_top_reasons(
    artifact: dict[str, Any] | None, features: dict[str, Any], prob: float
) -> list[dict[str, Any]]:
    """Compute top 3 local feature contributions (RF feature importance * normalized deviation)."""
    contributions: list[tuple[str, float, Any]] = []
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
            rf_importances = {}

    baselines = {
        "faults_last_90d": (1.0, 4.0),
        "days_since_service": (45.0, 135.0),
        "running_hours": (1500.0, 3300.0),
        "age_years": (4.0, 10.0),
        "temperature": (30.0, 22.0),
        "load": (0.5, 0.5),
    }

    for key, (base, scale) in baselines.items():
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


def predict_asset_risk(db: Session, asset: Asset) -> dict[str, Any]:
    artifact = load_risk_model()
    features = _derive_asset_features(db, asset)

    if artifact and "pipeline" in artifact:
        df = pd.DataFrame([features])
        prob = float(artifact["pipeline"].predict_proba(df)[0][1])
    else:
        # Deterministic fallback if model unavailable
        prob = min(
            0.95,
            max(
                0.08,
                0.15
                + 0.16 * features["faults_last_90d"]
                + 0.002 * features["days_since_service"],
            ),
        )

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
    reasons = _explain_top_reasons(artifact, features, prob)

    return {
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


def list_top_risky_assets(db: Session, limit: int = 5, allowed_units: set[str] | None = None) -> list[dict[str, Any]]:
    q = db.query(Asset)
    if allowed_units is not None:
        q = q.filter(Asset.unit_name.in_(allowed_units))
    assets = q.all()
    scored = [predict_asset_risk(db, a) for a in assets]
    scored.sort(key=lambda r: r["risk_probability"], reverse=True)
    return scored[:limit]
