"""
Synthetic / Demo Dataset Generator for SAINIK OS Predictive Maintenance.
WARNING: Strictly synthetic educational demonstration data. Not real equipment telemetry.
"""

from pathlib import Path
import csv
import math
import random

ASSET_TYPES = [
    "Armored Carrier",
    "Recon Drone",
    "Logistics Truck",
    "Command Jeep",
    "Artillery Tractor",
    "Signal Relay",
]

TERRAINS = ["desert", "mountain", "plains", "coastal"]


def generate_synthetic_dataset(
    output_path: Path | None = None, rows: int = 2000, seed: int = 42
) -> Path:
    rng = random.Random(seed)
    out = output_path or Path(__file__).resolve().parent / "synthetic_asset_data.csv"
    out.parent.mkdir(parents=True, exist_ok=True)

    headers = [
        "asset_type",
        "age_years",
        "running_hours",
        "days_since_service",
        "faults_last_90d",
        "terrain",
        "temperature",
        "load",
        "failed_within_30d",
    ]

    with out.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(headers)

        for _ in range(rows):
            asset_type = rng.choice(ASSET_TYPES)
            terrain = rng.choice(TERRAINS)
            age_years = round(rng.uniform(0.5, 14.0), 1)
            running_hours = round(rng.uniform(120, 4800), 0)
            days_since_service = rng.randint(2, 180)
            faults_last_90d = rng.choices([0, 1, 2, 3, 4, 5], weights=[40, 25, 16, 10, 6, 3])[0]
            temperature = round(rng.uniform(12.0, 52.0), 1)
            load = round(rng.uniform(0.2, 1.0), 2)

            terrain_penalty = {"desert": 0.45, "mountain": 0.55, "coastal": 0.25, "plains": 0.0}[terrain]
            type_penalty = {
                "Recon Drone": 0.35,
                "Artillery Tractor": 0.3,
                "Armored Carrier": 0.2,
                "Logistics Truck": 0.15,
                "Command Jeep": 0.05,
                "Signal Relay": 0.1,
            }[asset_type]

            # Logical risk score -> sigmoid probability
            logit = (
                -3.6
                + 0.72 * faults_last_90d
                + 0.018 * days_since_service
                + 0.00042 * running_hours
                + 0.11 * age_years
                + 1.35 * max(0.0, load - 0.65)
                + 0.04 * max(0.0, temperature - 36.0)
                + terrain_penalty
                + type_penalty
                + rng.gauss(0, 0.35)
            )
            prob = 1.0 / (1.0 + math.exp(-logit))
            failed_within_30d = 1 if prob >= 0.5 else 0

            writer.writerow(
                [
                    asset_type,
                    age_years,
                    int(running_hours),
                    days_since_service,
                    faults_last_90d,
                    terrain,
                    temperature,
                    load,
                    failed_within_30d,
                ]
            )

    return out


if __name__ == "__main__":
    path = generate_synthetic_dataset()
    print(f"Generated 2000 synthetic/demo rows at {path}")
