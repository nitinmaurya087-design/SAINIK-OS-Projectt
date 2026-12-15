# SAINIK OS — Privacy & Unit Visibility Model

- **Fictional Data Only**: All units (`Alpha Squadron`, `Bravo Battery`, `Recon Wing`, etc.) and coordinates are synthetic demonstration data.
- **Unit-Level Scoping**:
  - Commanders see all fictional units.
  - When `PRIVACY_STRICT_UNIT_SCOPE=true` (or `?privacy_scope=unit` is requested), Technicians only see their own `user.unit_name` plus units covered by an active, non-expired `VisibilityGrant`.
- **Temporary SOS / Exercise Grants**:
  - Commanders can create time-bounded `sos` or `exercise` visibility grants (`POST /privacy/grants`) and revoke them immediately (`POST /privacy/grants/{id}/revoke`).
  - Every grant creation and revocation is appended to the SHA-256 tamper-evident `audit_logs` chain.
- **Data Minimization**: JWT tokens and passwords are never stored in IndexedDB or Service Worker caches.
