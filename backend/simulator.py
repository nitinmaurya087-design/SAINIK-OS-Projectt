"""
SAINIK OS — GPS Telemetry Simulator
Simulates realistic tactical vehicle movement for operational assets
by posting position updates to the FastAPI backend every 2.5 seconds.
"""
import argparse
import math
import os
import random
import time
import requests


API_URL = os.getenv("SAINIK_API_URL", "http://127.0.0.1:8000")
USERNAME = os.getenv("SAINIK_SIM_USER", "commander")
PASSWORD = os.getenv("SAINIK_SIM_PASSWORD", "Commander@123")


def authenticate(session: requests.Session, base_url: str) -> str:
    resp = session.post(
        f"{base_url}/auth/login",
        json={"username": USERNAME, "password": PASSWORD},
        timeout=10,
    )
    resp.raise_for_status()
    return resp.json()["access_token"]


def step_position(lat: float, lon: float, heading: float, speed_kmh: float, dt_sec: float):
    # Convert speed (km/h) into small degree delta for visual clarity on tactical map
    # Use a gentle 6x tactical time-compression factor so movement is clearly visible in UI
    effective_km = (max(speed_kmh, 25.0) / 3600.0) * dt_sec * 6.0
    heading_rad = math.radians(heading)
    d_lat = (effective_km / 111.0) * math.cos(heading_rad)
    d_lon = (effective_km / (111.0 * max(math.cos(math.radians(lat)), 0.2))) * math.sin(heading_rad)

    new_lat = lat + d_lat
    new_lon = lon + d_lon
    # Keep within sector bounds (26.85..26.96, 70.84..70.98)
    new_heading = (heading + random.uniform(-12.0, 12.0)) % 360.0
    if new_lat < 26.85 or new_lat > 26.96 or new_lon < 70.84 or new_lon > 70.98:
        new_heading = (heading + 180.0) % 360.0
        new_lat = min(max(new_lat, 26.855), 26.955)
        new_lon = min(max(new_lon, 70.845), 70.975)
    new_speed = round(max(18.0, min(75.0, (speed_kmh or 35.0) + random.uniform(-4.0, 4.0))), 1)
    return round(new_lat, 6), round(new_lon, 6), round(new_heading, 1), new_speed


def run_simulator(base_url: str, interval: float, max_ticks: int | None = None):
    session = requests.Session()
    token = authenticate(session, base_url)
    session.headers.update({"Authorization": f"Bearer {token}"})
    print(f"[GPS Simulator] Connected to {base_url}. Streaming position updates every {interval}s...")

    tick = 0
    while max_ticks is None or tick < max_ticks:
        try:
            resp = session.get(f"{base_url}/assets", timeout=10)
            if resp.status_code == 401:
                token = authenticate(session, base_url)
                session.headers.update({"Authorization": f"Bearer {token}"})
                resp = session.get(f"{base_url}/assets", timeout=10)
            resp.raise_for_status()
            assets = resp.json()

            moved = 0
            for asset in assets:
                if asset["status"] != "operational" or asset["asset_type"] == "Signal Relay":
                    continue
                new_lat, new_lon, new_heading, new_speed = step_position(
                    asset["latitude"],
                    asset["longitude"],
                    asset.get("heading", 0.0),
                    asset.get("speed_kmh", 35.0),
                    interval,
                )
                upd = session.post(
                    f"{base_url}/assets/{asset['id']}/position",
                    json={
                        "latitude": new_lat,
                        "longitude": new_lon,
                        "heading": new_heading,
                        "speed_kmh": new_speed,
                    },
                    timeout=10,
                )
                upd.raise_for_status()
                moved += 1

            tick += 1
            print(f"[GPS Simulator] Tick {tick}: updated {moved} operational mobile assets")
        except KeyboardInterrupt:
            print("\n[GPS Simulator] Stopped by user.")
            break
        except Exception as exc:
            print(f"[GPS Simulator] Error: {exc}")

        if max_ticks is not None and tick >= max_ticks:
            break
        time.sleep(interval)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="SAINIK OS GPS Telemetry Simulator")
    parser.add_argument("--url", default=API_URL, help="Backend API base URL")
    parser.add_argument("--interval", type=float, default=2.5, help="Update interval in seconds")
    parser.add_argument("--ticks", type=int, default=None, help="Optional max ticks before exiting")
    args = parser.parse_args()
    run_simulator(args.url, args.interval, args.ticks)
