# SAINIK OS — Public Testing Guide

## 1. Safe Public Testing Scope

Public visitors can safely evaluate the presentation website without authentication:
- Landing & overview pages: `/`, `/showcase`, `/platform`, `/geospatial`, `/operations`, `/intelligence`, `/security-overview`, `/media`, `/about`
- Contact & evaluation form: `/contact`
- Secure portal login page: `/login`

## 2. Rules for Safe Public Testing

- **Do not** test destructive CRUD operations against production accounts or production operational data.
- **Do not** submit real personal secrets or sensitive operational details in `/contact`.
- All `/dashboard`, `/assets`, `/faults`, `/maintenance`, `/inventory`, `/map`, `/field`, `/reports`, `/security`, `/assistant`, and `/planner` routes require authenticated credentials and redirect unauthenticated visitors to `/login`.

## 3. Local Sandbox Testing Commands

```bash
# Backend unit & integration tests (isolated SQLite)
cd backend && .venv/bin/pytest -v

# Frontend unit tests & production build check
cd frontend && npx vitest run && npm run build

# Playwright E2E suite (requires local backend on :8000 and preview on :4173)
cd frontend && npm run test:e2e
```

## 4. External Hardware / Service Verification Checklist

The following items require real-world external resources and are currently marked **NOT VERIFIED - external**:
1. **SMTP Inbox Delivery**: Configure valid `SMTP_*` and `CONTACT_NOTIFY_TO` env vars on Render, submit a test request on `/contact`, and confirm receipt in the destination inbox.
2. **Physical QR Camera Scan**: Open `/field` on a physical mobile/desktop device with a camera, grant camera permission, and scan a printed/displayed asset QR code.
3. **Real Android GPS**: Open `/map` on a physical Android device over HTTPS, grant precise location permission, tap `Locate`, and verify the GPS marker and accuracy badge match physical location.
