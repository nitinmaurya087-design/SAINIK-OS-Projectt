"""
Train RandomForest Predictive Maintenance Model on Synthetic/Demo Data.
Saves backend/ml/model.joblib and prints Precision, Recall, and ROC-AUC.
"""

from pathlib import Path
import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

from ml.generate_data import generate_synthetic_dataset

CATEGORICAL_FEATURES = ["asset_type", "terrain"]
NUMERIC_FEATURES = [
    "age_years",
    "running_hours",
    "days_since_service",
    "faults_last_90d",
    "temperature",
    "load",
]


def train_model(
    csv_path: Path | None = None, model_path: Path | None = None
) -> dict[str, float | str]:
    base_dir = Path(__file__).resolve().parent
    data_file = csv_path or (base_dir / "synthetic_asset_data.csv")
    if not data_file.exists():
        generate_synthetic_dataset(data_file)

    df = pd.read_csv(data_file)
    X = df[CATEGORICAL_FEATURES + NUMERIC_FEATURES]
    y = df["failed_within_30d"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    preprocessor = ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore"), CATEGORICAL_FEATURES),
            ("num", "passthrough", NUMERIC_FEATURES),
        ]
    )

    pipeline = Pipeline(
        steps=[
            ("prep", preprocessor),
            (
                "rf",
                RandomForestClassifier(
                    n_estimators=120,
                    max_depth=10,
                    min_samples_leaf=3,
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )

    pipeline.fit(X_train, y_train)
    y_pred = pipeline.predict(X_test)
    y_prob = pipeline.predict_proba(X_test)[:, 1]

    precision = float(precision_score(y_test, y_pred, zero_division=0))
    recall = float(recall_score(y_test, y_pred, zero_division=0))
    roc_auc = float(roc_auc_score(y_test, y_prob))

    out_model = model_path or (base_dir / "model.joblib")
    artifact = {
        "pipeline": pipeline,
        "categorical_features": CATEGORICAL_FEATURES,
        "numeric_features": NUMERIC_FEATURES,
        "metrics": {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "roc_auc": round(roc_auc, 4),
        },
        "is_synthetic_demo": True,
    }
    joblib.dump(artifact, out_model)
    print(
        f"Trained RandomForest (Synthetic/Demo) -> Precision: {precision:.4f}, "
        f"Recall: {recall:.4f}, ROC-AUC: {roc_auc:.4f} | Saved: {out_model}"
    )
    return {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "roc_auc": round(roc_auc, 4),
        "model_path": str(out_model),
    }


if __name__ == "__main__":
    train_model()
