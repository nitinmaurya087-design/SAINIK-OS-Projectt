# SAINIK OS — Camera QR Scanning Setup

- **Implementation**: `AssetsPage.tsx` generates HMAC-SHA256 signed QR codes via `GET /assets/{id}/qr-token` and `qrcode`. `FieldReportPage.tsx` provides:
  - Live camera preview (`navigator.mediaDevices.getUserMedia`) with `BarcodeDetector` (`formats: ["qr_code"]`), front/rear camera toggle, duplicate-scan prevention, and automatic stream cleanup on close/unmount.
  - Manual asset code or pasted QR JSON payload fallback (`handleQrApply`).
- **Permissions**: Requires HTTPS (or `localhost` / `127.0.0.1`) and browser camera permission.
- **Browser Support**: `BarcodeDetector` is supported in Chromium-based browsers on desktop/Android; Safari/Firefox fall back to the manual asset code / QR paste input.
