# SAINIK OS — Offline Map Setup

- **Current Status**: Online OpenStreetMap (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) is active with attribution `© OpenStreetMap contributors`. Local offline tile server is **SKIPPED** because no legally sourced `.mbtiles` or `.pmtiles` dataset is bundled in the repository.
- **Legal Activation Steps**:
  1. Obtain a legally licensed regional MBTiles/PMTiles extract (e.g., OpenStreetMap-derived Geofabrik/Protomaps extract with ODbL attribution).
  2. Serve it locally using a free open-source tile server (e.g., `tileserver-gl-light` or `martin`) on `http://127.0.0.1:8080`.
  3. Set `VITE_MAP_TILES_URL=http://127.0.0.1:8080/styles/basic-preview/{z}/{x}/{y}.png` in `frontend/.env` and rebuild (`npm run build`).
