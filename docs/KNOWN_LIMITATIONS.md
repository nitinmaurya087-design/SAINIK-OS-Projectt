# SAINIK OS — Known Limitations

1. **Local Offline Map Tiles (`SKIPPED`)**: No legally sourced MBTiles/PMTiles regional dataset is bundled inside this repository. The map uses OpenStreetMap raster tiles online (`tile.openstreetmap.org`) with attribution and configurable `VITE_MAP_TILES_URL`.
2. **Physical Camera QR Scanning (`NOT TESTED`)**: QR generation (`GET /assets/{id}/qr-token` HMAC-SHA256 + `qrcode` PNG modal) and manual/paste QR lookup are verified; physical camera scanning (`BarcodeDetector`) requires a hardware camera and compatible browser.
3. **Physical Microphone Voice Recognition (`NOT TESTED`)**: Hinglish (`hi-IN`) / English (`en-IN`) Web Speech API transcription has an editable transcript and full text fallback; physical microphone input was not tested in headless CI.
4. **Git Repository**: The workspace directory is not initialized as a `.git` repository.
5. **Educational Prototype**: All vehicles, units, coordinates, and inventory items are fictional demonstration data. Not approved for real military or operational deployment.
6. **Non-Blocking Warnings**: Pytest reports 3 upstream/deprecation warnings (`Starlette TestClient httpx2`, `Pydantic` class `Config`, `Field(..., ne=0)`).
