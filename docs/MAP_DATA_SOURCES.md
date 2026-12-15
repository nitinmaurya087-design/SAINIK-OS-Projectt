# SAINIK OS — Map Data Sources & Offline Tiles

- **Default Online Layer**: OpenStreetMap raster tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) with required attribution `© OpenStreetMap contributors`. Configurable via `VITE_MAP_TILES_URL`.
- **Optional Satellite Layer**: Configured via `VITE_SATELLITE_TILES_URL` (e.g., Esri World Imagery, legally licensed Sentinel-2 cloudless tiles, or ISRO Bhuvan WMTS/XYZ layer where authorized).
- **Local Offline MBTiles / PMTiles (Optional)**:
  - Never bulk-scrape `tile.openstreetmap.org`.
  - Use legally sourced regional extracts (e.g. Protomaps PMTiles or Geofabrik-derived MBTiles served via a free local tile server such as `tileserver-gl-light` or `martin`) and point `VITE_MAP_TILES_URL` to `http://127.0.0.1:8080/tiles/{z}/{x}/{y}.png`.
- **Fallback**: When offline without a local tile server, markers and asset telemetry remain functional while base map tiles gracefully degrade.
