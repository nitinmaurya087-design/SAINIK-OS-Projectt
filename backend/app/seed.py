from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.models import Asset, Fault, GeoAOI, InventoryItem, MaintenanceRecord, StockMovement, User


SEED_ASSETS = [
    ("SNK-01", "Vajra APC-01", "Armored Carrier", "operational", "Alpha Squadron", 26.9124, 70.9083, 45.0, 38.0),
    ("SNK-02", "Vajra APC-02", "Armored Carrier", "operational", "Alpha Squadron", 26.9210, 70.9230, 90.0, 42.0),
    ("SNK-03", "Garuda UAV-01", "Recon Drone", "operational", "Recon Wing", 26.9350, 70.8950, 120.0, 68.0),
    ("SNK-04", "Garuda UAV-02", "Recon Drone", "faulty", "Recon Wing", 26.9010, 70.8820, 0.0, 0.0),
    ("SNK-05", "Shakti Truck-01", "Logistics Truck", "operational", "Supply Convoy", 26.8890, 70.9150, 180.0, 32.0),
    ("SNK-06", "Shakti Truck-02", "Logistics Truck", "maintenance", "Supply Convoy", 26.8950, 70.9350, 0.0, 0.0),
    ("SNK-07", "Raksha Jeep-01", "Command Jeep", "operational", "HQ Guard", 26.9180, 70.9110, 270.0, 45.0),
    ("SNK-08", "Raksha Jeep-02", "Command Jeep", "operational", "HQ Guard", 26.9270, 70.9410, 15.0, 40.0),
    ("SNK-09", "Pinaka Tractor-01", "Artillery Tractor", "operational", "Bravo Battery", 26.8780, 70.8750, 60.0, 25.0),
    ("SNK-10", "Pinaka Tractor-02", "Artillery Tractor", "faulty", "Bravo Battery", 26.8720, 70.8990, 0.0, 0.0),
    ("SNK-11", "Akash Relay-01", "Signal Relay", "operational", "Signals Corps", 26.9420, 70.9180, 0.0, 0.0),
    ("SNK-12", "Akash Relay-02", "Signal Relay", "operational", "Signals Corps", 26.9050, 70.9520, 0.0, 0.0),
    ("SNK-13", "Vajra APC-03", "Armored Carrier", "operational", "Alpha Squadron", 26.9310, 70.8710, 300.0, 36.0),
    ("SNK-14", "Vajra APC-04", "Armored Carrier", "maintenance", "Alpha Squadron", 26.9150, 70.8640, 0.0, 0.0),
    ("SNK-15", "Shakti Truck-03", "Logistics Truck", "operational", "Supply Convoy", 26.8650, 70.9280, 210.0, 34.0),
    ("SNK-16", "Garuda UAV-03", "Recon Drone", "operational", "Recon Wing", 26.9480, 70.9450, 135.0, 72.0),
    ("SNK-17", "Raksha Jeep-03", "Command Jeep", "operational", "Charlie Patrol", 26.8830, 70.9480, 75.0, 48.0),
    ("SNK-18", "Pinaka Tractor-03", "Artillery Tractor", "operational", "Bravo Battery", 26.8990, 70.8580, 110.0, 28.0),
    ("SNK-19", "Akash Relay-03", "Signal Relay", "faulty", "Signals Corps", 26.9240, 70.9610, 0.0, 0.0),
    ("SNK-20", "Shakti Truck-04", "Logistics Truck", "maintenance", "Supply Convoy", 26.8740, 70.9120, 0.0, 0.0),
]


def seed_database(db: Session) -> None:
    """Idempotently seed demo users, 20 fictional assets, and initial faults."""
    commander = db.query(User).filter(User.username == "commander").first()
    if not commander:
        commander = User(
            username="commander",
            email="commander@sainikos.local",
            full_name="Col. Vikram Rathore",
            role="commander",
            hashed_password=hash_password("Commander@123"),
        )
        db.add(commander)

    technician = db.query(User).filter(User.username == "technician").first()
    if not technician:
        technician = User(
            username="technician",
            email="tech1@sainikos.local",
            full_name="Sgt. Arjun Verma",
            role="technician",
            hashed_password=hash_password("Tech@123"),
        )
        db.add(technician)

    db.commit()
    db.refresh(commander)
    db.refresh(technician)

    if db.query(Asset).count() == 0:
        now = datetime.now(timezone.utc)
        for idx, item in enumerate(SEED_ASSETS):
            code, name, asset_type, status, unit_name, lat, lon, heading, speed = item
            asset = Asset(
                code=code,
                name=name,
                asset_type=asset_type,
                status=status,
                unit_name=unit_name,
                latitude=lat,
                longitude=lon,
                heading=heading,
                speed_kmh=speed,
                last_updated=now - timedelta(minutes=idx * 2),
                created_at=now - timedelta(days=5),
            )
            db.add(asset)
        db.commit()

    if db.query(Fault).count() == 0:
        assets_by_code = {a.code: a for a in db.query(Asset).all()}
        now = datetime.now(timezone.utc)
        sample_faults = [
            (
                "SNK-04",
                "Telemetry Link Dropout",
                "Uplink packet loss exceeding 60% during sector sweep. Requires RF module swap.",
                "high",
                "open",
                now - timedelta(hours=3),
            ),
            (
                "SNK-10",
                "Hydraulic Pressure Warning",
                "Primary stabilizer manifold pressure dropped below 140 bar on startup.",
                "critical",
                "open",
                now - timedelta(hours=2),
            ),
            (
                "SNK-19",
                "Generator Voltage Fluctuation",
                "Auxiliary power unit fluctuating between 18V and 29V under load.",
                "medium",
                "in_progress",
                now - timedelta(hours=5),
            ),
            (
                "SNK-06",
                "Scheduled 500km Brake Inspection",
                "Routine pad and rotor clearance check at forward depot.",
                "low",
                "resolved",
                now - timedelta(days=1),
            ),
        ]
        for code, title, desc, severity, f_status, created in sample_faults:
            asset = assets_by_code.get(code)
            if asset:
                db.add(
                    Fault(
                        asset_id=asset.id,
                        title=title,
                        description=desc,
                        severity=severity,
                        status=f_status,
                        reported_by_id=technician.id,
                        reported_by_name=technician.full_name,
                        created_at=created,
                        updated_at=created,
                    )
                )
        db.commit()

    if db.query(InventoryItem).count() == 0:
        now = datetime.now(timezone.utc)
        seed_items = [
            ("SP-RF-01", "VHF Telemetry Transceiver Module", "Electronics", True, "Recon Drone,Signal Relay", "Modular RF uplink transceiver for field telemetry.", "units", 8, 3, 1, "Depot Alpha", "serviceable"),
            ("SP-HYD-02", "Stabilizer Hydraulic Seal Kit", "Hydraulics", True, "Artillery Tractor,Armored Carrier", "High-pressure manifold O-ring and piston seal kit.", "kits", 2, 4, 0, "Depot Bravo", "serviceable"),
            ("SP-GEN-03", "28V Auxiliary Alternator Assembly", "Electronics", True, "Signal Relay,Command Jeep", "Regulated field generator alternator.", "units", 0, 2, 0, "Depot Alpha", "serviceable"),
            ("SP-BRK-04", "Heavy-Duty Ceramic Brake Pad Set", "Drivetrain", True, "Logistics Truck,Armored Carrier", "Axle brake pad replacement set.", "sets", 14, 5, 2, "Depot Charlie", "serviceable"),
            ("SP-FLT-05", "Turbine Air Intake Filter", "Consumable", True, "Recon Drone,Command Jeep", "Particulate intake filter for desert ops.", "units", 18, 6, 0, "Depot Alpha", "serviceable"),
            ("CON-OIL-06", "Synthetic Hydraulic Fluid (20L)", "Consumable", False, "Artillery Tractor,Armored Carrier,Logistics Truck", "ISO VG 46 tactical hydraulic fluid drum.", "drums", 6, 4, 0, "Depot Bravo", "serviceable"),
            ("SP-TRK-07", "Track Tensioner Actuator", "Drivetrain", True, "Armored Carrier,Artillery Tractor", "Heavy track tensioning hydraulic cylinder.", "units", 3, 3, 0, "Depot Charlie", "inspected"),
            ("CON-BAT-08", "24V AGM Field Battery Pack", "Electronics", False, "Command Jeep,Signal Relay,Logistics Truck", "Sealed deep-cycle tactical vehicle battery.", "packs", 11, 4, 1, "Depot Alpha", "serviceable"),
        ]
        created_items: list[InventoryItem] = []
        for code, name, cat, is_sp, compat, desc, unit, qty, min_qty, res, loc, cond in seed_items:
            item = InventoryItem(
                item_code=code,
                name=name,
                category=cat,
                is_spare_part=is_sp,
                compatible_asset_types=compat,
                description=desc,
                unit=unit,
                quantity_available=qty,
                minimum_stock_level=min_qty,
                reserved_quantity=res,
                location=loc,
                condition=cond,
                created_at=now - timedelta(days=3),
                updated_at=now - timedelta(hours=6),
            )
            db.add(item)
            created_items.append(item)
        db.flush()

        for item in created_items[:3]:
            db.add(
                StockMovement(
                    item_id=item.id,
                    movement_type="adjustment",
                    quantity_delta=item.quantity_available,
                    reference_type="seed",
                    notes="Initial demo depot stock allocation",
                    performed_by_id=commander.id,
                    performed_by_name=commander.full_name,
                    created_at=now - timedelta(days=3),
                )
            )
        db.commit()

    if db.query(MaintenanceRecord).count() == 0:
        assets_by_code = {a.code: a for a in db.query(Asset).all()}
        now = datetime.now(timezone.utc)
        snk06 = assets_by_code.get("SNK-06")
        if snk06:
            db.add(
                MaintenanceRecord(
                    asset_id=snk06.id,
                    fault_id=None,
                    title="Scheduled 500km Drivetrain & Brake Overhaul",
                    notes="Routine depot inspection and brake pad clearance check.",
                    status="in_progress",
                    authorized_by_id=commander.id,
                    authorized_by_name=commander.full_name,
                    created_at=now - timedelta(hours=10),
                    updated_at=now - timedelta(hours=4),
                )
            )
            db.commit()

    if db.query(GeoAOI).count() == 0:
        import json
        now = datetime.now(timezone.utc)
        demo_aois = [
            (
                "Sector-7 Alpha Patrol Box",
                "sector",
                "Alpha Squadron",
                [[[70.895, 26.905], [70.935, 26.905], [70.935, 26.932], [70.895, 26.932], [70.895, 26.905]]],
                11.8,
                26.9185,
                70.915,
                "Fictional primary armored patrol AOI.",
            ),
            (
                "Bravo Battery Logistics Corridor",
                "zone",
                "Bravo Battery",
                [[[70.865, 26.870], [70.905, 26.870], [70.905, 26.895], [70.865, 26.895], [70.865, 26.870]]],
                11.0,
                26.8825,
                70.885,
                "Fictional artillery & supply corridor AOI.",
            ),
        ]
        for name, a_type, unit, coords, area, clat, clon, notes in demo_aois:
            db.add(
                GeoAOI(
                    name=name,
                    aoi_type=a_type,
                    unit_name=unit,
                    geometry_json=json.dumps({"type": "Polygon", "coordinates": coords}),
                    area_sq_km=area,
                    center_lat=clat,
                    center_lon=clon,
                    notes=notes,
                    created_by_id=commander.id,
                    created_by_name=commander.full_name,
                    created_at=now - timedelta(days=2),
                    updated_at=now - timedelta(days=2),
                )
            )
        db.commit()
