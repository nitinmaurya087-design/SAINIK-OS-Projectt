# SAINIK OS — Security Model

- **Authentication**: Password hashing via `bcrypt`, JWT signed with `HS256` (`SECRET_KEY` env var), configurable expiry (`ACCESS_TOKEN_EXPIRE_MINUTES`).
- **Rate Limiting**: In-memory sliding-window rate limiter on `/auth/login` (`LOGIN_RATE_LIMIT_PER_MIN`, default 30/min per IP).
- **HTTP Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
- **RBAC**: Commander-only enforcement (`require_commander`) on asset CRUD, fault status transitions, inventory adjustments, maintenance authorization, and privacy grants.
- **Upload Security**: Photo attachments restrict MIME types (`image/jpeg`, `image/png`, `image/webp`), enforce `<= 5 MB` limit, assign UUID filenames, and block path traversal on `/uploads/{filename}`.
- **Tamper-Evident Audit**: SHA-256 hash-chained `audit_logs` verifiable via `GET /audit/verify`.
- **Disclaimer**: Demo credentials (`commander`/`Commander@123`, `technician`/`Tech@123`) and default `SECRET_KEY` are for local educational testing only.
