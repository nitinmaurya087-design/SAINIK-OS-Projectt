from typing import Any
import numpy as np
from sklearn.ensemble import IsolationForest
from sqlalchemy.orm import Session

from app.audit_service import append_audit_log
from app.intelligence.predictive import _derive_asset_features
from app.models import Asset, User


def detect_telemetry_anomalies(
    db: Session,
    *,
    record_audit: bool = False,
    actor: User | None = None,
) -> dict[str, Any]:
    assets = db.query(Asset).order_by(Asset.code.asc()).all()
    if not assets:
        return {"total_assets": 0, "anomaly_count": 0, "anomalies": [], "is_synthetic_demo": True}

    rows = []
    feats_list = []
    for a in assets:
        f = _derive_asset_features(db, a)
        feats_list.append(f)
        rows.append([a.speed_kmh, f["temperature"], f["load"], f["faults_last_90d"], f["days_since_service"]])

    X = np.array(rows, dtype=float)
    means = X.mean(axis=0)
    stds = np.where(X.std(axis=0) > 1e-6, X.std(axis=0), 1.0)
    z_scores = np.abs((X - means) / stds)
    max_z = z_scores.max(axis=1)

    preds = np.ones(len(assets), dtype=int)
    if len(assets) >= 5:
        iso = IsolationForest(contamination=0.15, random_state=42)
        preds = iso.fit_predict(X)

    anomalies: list[dict[str, Any]] = []
    for idx, asset in enumerate(assets):
        is_iso_anom = int(preds[idx]) == -1
        z_val = round(float(max_z[idx]), 2)
        is_z_anom = z_val >= 2.0
        if is_iso_anom or is_z_anom or asset.status == "faulty":
            anomalies.append(
                {
                    "asset_id": asset.id,
                    "code": asset.code,
                    "name": asset.name,
                    "status": asset.status,
                    "z_score": z_val,
                    "isolation_forest_flag": is_iso_anom,
                    "severity": "HIGH" if (is_iso_anom and z_val >= 2.0) or asset.status == "faulty" else "MEDIUM",
                    "reason": (
                        "Asset in faulty state with elevated telemetry deviation"
                        if asset.status == "faulty"
                        else f"Telemetry outlier (z={z_val}, IsolationForest={is_iso_anom})"
                    ),
                }
            )

    if record_audit and actor is not None:
        append_audit_log(
            db,
            action="ANOMALY_SCAN",
            entity_type="telemetry",
            entity_id="fleet",
            actor_id=actor.id,
            actor_name=actor.full_name,
            details={"anomaly_count": len(anomalies), "total_assets": len(assets)},
        )
        db.commit()

    return {
        "total_assets": len(assets),
        "anomaly_count": len(anomalies),
        "anomalies": anomalies,
        "is_synthetic_demo": True,
    }
