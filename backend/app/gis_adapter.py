import math
from typing import Any


def validate_and_normalize_geometry(raw_geom: dict[str, Any]) -> tuple[dict[str, Any], float, float, float]:
    """
    Validate and sanitize GeoJSON Polygon or Point geometry.
    Returns (normalized_geometry, area_sq_km, center_lat, center_lon).
    """
    if not isinstance(raw_geom, dict):
        raise ValueError("Geometry must be a JSON object")

    geom = raw_geom.get("geometry", raw_geom) if raw_geom.get("type") == "Feature" else raw_geom
    gtype = geom.get("type")
    coords = geom.get("coordinates")

    if gtype == "Point":
        if not isinstance(coords, list) or len(coords) < 2:
            raise ValueError("Point coordinates must be [lon, lat]")
        lon, lat = float(coords[0]), float(coords[1])
        if not (-180.0 <= lon <= 180.0 and -90.0 <= lat <= 90.0):
            raise ValueError("Point coordinates out of valid WGS84 bounds")
        return {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]}, 0.0, round(lat, 6), round(lon, 6)

    if gtype == "Polygon":
        if not isinstance(coords, list) or len(coords) == 0:
            raise ValueError("Polygon must contain at least one ring")
        ring = coords[0]
        if not isinstance(ring, list) or len(ring) < 3:
            raise ValueError("Polygon outer ring must have at least 3 vertices")
        if len(ring) > 500:
            raise ValueError("Polygon vertex count exceeds limit (500)")

        clean_ring: list[list[float]] = []
        for pt in ring:
            if not isinstance(pt, list) or len(pt) < 2:
                raise ValueError("Each polygon vertex must be [lon, lat]")
            lon, lat = float(pt[0]), float(pt[1])
            if not (-180.0 <= lon <= 180.0 and -90.0 <= lat <= 90.0):
                raise ValueError("Polygon coordinate out of valid WGS84 bounds")
            clean_ring.append([round(lon, 6), round(lat, 6)])

        if clean_ring[0] != clean_ring[-1]:
            clean_ring.append(clean_ring[0])
        if len(clean_ring) < 4:
            raise ValueError("Closed polygon ring must have at least 4 coordinates")

        center_lon = round(sum(p[0] for p in clean_ring[:-1]) / (len(clean_ring) - 1), 6)
        center_lat = round(sum(p[1] for p in clean_ring[:-1]) / (len(clean_ring) - 1), 6)
        area_sq_km = round(_approx_polygon_area_sq_km(clean_ring, center_lat), 3)
        return {"type": "Polygon", "coordinates": [clean_ring]}, area_sq_km, center_lat, center_lon

    raise ValueError(f"Unsupported geometry type '{gtype}'. Allowed: Polygon, Point")


def _approx_polygon_area_sq_km(ring: list[list[float]], ref_lat: float) -> float:
    km_per_lat = 111.32
    km_per_lon = 111.32 * max(math.cos(math.radians(ref_lat)), 0.1)
    pts = [(p[0] * km_per_lon, p[1] * km_per_lat) for p in ring]
    area = 0.0
    for i in range(len(pts) - 1):
        area += (pts[i][0] * pts[i + 1][1]) - (pts[i + 1][0] * pts[i][1])
    return abs(area) / 2.0


def point_in_polygon(lon: float, lat: float, geom: dict[str, Any]) -> bool:
    if geom.get("type") != "Polygon":
        return False
    ring = geom.get("coordinates", [[]])[0]
    if len(ring) < 4:
        return False
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if ((yi > lat) != (yj > lat)) and (
            lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi
        ):
            inside = not inside
        j = i
    return inside
