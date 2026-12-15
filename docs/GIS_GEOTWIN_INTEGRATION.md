# SAINIK OS + GeoTwin GIS & 3D Integration

## License & Architecture Audit
- **GeoTwin Audit**: Inspected `GauravDey-SOT-25/GeoTwin`. Because no permissive source-code `LICENSE` file was present in that repository (only `LICENSE_ATTRIBUTION.md` for third-party datasets/models), **zero GeoTwin source files were copied**.
- **Independent Implementation**: Equivalent 2D AOI drawing, GIS adapter APIs, 3D CesiumJS globe, and 3D Three.js tactical mesh features were independently implemented in SAINIK OS using MIT/Apache-2.0 open-source libraries (`cesium`, `three`, `terra-draw`, `terra-draw-maplibre-gl-adapter`).

## Backend GIS Adapter (`backend/app/routers_gis.py`)
- `GET /gis/status` — Adapter capabilities & optional GeoTwin ML worker status.
- `GET /gis/features` — GeoJSON `FeatureCollection` of permitted SAINIK OS assets + saved `GeoAOI` polygons.
- `GET /gis/aois` / `POST /gis/aois` / `DELETE /gis/aois/{id}` — WGS84 GeoJSON validation, area calculation, SHA-256 audit logging, and unit-level privacy enforcement.
- `POST /gis/aois/{id}/analyze` — Local ray-casting asset-in-AOI analysis + optional `GEOTWIN_API_URL` ML proxy (`GEOTWIN_ML_ENABLED=false` by default with graceful fallback).

## Frontend 2D & 3D Visualization (`frontend/src/pages/ForceViewMapPage.tsx`)
- **2D MapLibre**: 20 live asset markers, status filters, OSM/Satellite layer switcher, `terra-draw` polygon/rectangle drawing, saved AOI GeoJSON overlay, and offline Dexie AOI caching.
- **3D CesiumJS Globe** (`CesiumGlobeViewer.tsx`): Lazy-loaded 3D globe using free OpenStreetMap imagery (no paid Cesium Ion token required) with 3D asset beacons and extruded AOI polygons.
- **3D Three.js Mesh** (`ThreeTacticalViewer.tsx`): Lazy-loaded offline-safe 3D tactical sector grid, extruded AOI volumes, and asset beacons.
