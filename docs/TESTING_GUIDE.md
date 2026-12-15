# SAINIK OS — Testing Guide

## Automated Backend Tests (Pytest)

```bash
cd backend
.venv/bin/python -m pytest -q
```

Covers: authentication, RBAC, 20 seeded assets, fault lifecycle, sync push/pull, `op_id` deduplication, concurrent duplicates, transaction rollback, version conflicts, inventory stock rules, and maintenance workflow.

## Automated Frontend Tests (Vitest + fake-indexeddb)

```bash
cd frontend
npm test
npm run build
```

Covers: protected routes, login errors, dashboard KPIs, asset RBAC, atomic IndexedDB transactions, rollback on failure, offline queuing, FIFO outbox, exponential backoff, conflict resolution, cursor persistence, concurrency guard, and inventory/maintenance UI.

## Manual Browser Offline Verification

Playwright is not bundled in this repository. To verify service-worker offline reload in Chrome:

1. Run `cd frontend && npm run build && npm run preview` (with backend running on `:8000`).
2. Visit `http://127.0.0.1:4173`, log in as `technician` (`Tech@123`), and open `/field`.
3. In Chrome DevTools -> **Network**, switch to **Offline**.
4. Submit 3 fault reports, refresh the page while offline, and confirm all 3 remain `PENDING`.
5. Switch back to **No throttling** and confirm automatic sync assigns `Server #ID`s.
