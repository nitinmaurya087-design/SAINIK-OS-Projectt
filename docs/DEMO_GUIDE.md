# SAINIK OS — Complete Demonstration Guide

> **Educational Prototype Notice**: All vehicles, units, coordinates, and inventory items are fictional demonstration data. This prototype is not approved for real military or operational use.

## Problem Statement
Field maintenance teams operating in intermittent or denied-network environments need to log equipment defects without data loss, while command centers require authoritative readiness, spare-parts visibility, and conflict-safe synchronization.

## Demo Walkthrough (20 Steps)

1. **Commander Login**: Open `/login` and sign in as `commander` (`Commander@123`).
2. **Dashboard Overview (`/`)**: Inspect 20 fictional assets, readiness percentage (`(operational_assets / total_assets) * 100`), open critical faults, low-stock parts, and maintenance backlog.
3. **Asset Registry (`/assets`)**: Search `SNK-01`, filter by type/status, and view telemetry details.
4. **ForceView Live Map (`/map`)**: View all 20 assets on OpenStreetMap tiles; click any marker for live coordinates, heading, and speed.
5. **GPS Simulator**: Run `simulator.py` and watch operational vehicles move in real time.
6. **Technician Login**: Open a second session and sign in as `technician` (`Tech@123`).
7. **Online Fault Report (`/field`)**: Submit a fault while online and observe immediate sync (`SYNCED`).
8. **Offline Fault Submission**: Switch browser DevTools to **Offline** and submit 2 fault reports; confirm `OFFLINE` badge and `PENDING` queue.
9. **Internet Restoration**: Switch DevTools back to Online.
10. **Automatic Sync**: Observe `Pending` drop to `0` and `Server #ID`s assigned.
11. **Commander Notification**: Observe toast alert and updated bell badge in Commander session.
12. **Fault Review (`/faults`)**: Inspect the synchronized fault and click **Authorize Maintenance & Issue Parts**.
13. **Maintenance Authorization (`/maintenance`)**: Authorize repair (asset moves to `maintenance`).
14. **Spare-Part Availability (`/inventory`)**: Check stock levels and low-stock warnings.
15. **Spare-Part Issue**: Issue a compatible spare part; verify `quantity_available` decreases.
16. **Movement Audit**: Open the **Movements** tab to verify the recorded `issue` delta.
17. **Complete Maintenance (`/maintenance`)**: Mark the work order `Complete`; linked fault resolves and asset returns to `operational`.
18. **Readiness Update (`/`)**: Verify readiness percentage and maintenance backlog update.
19. **Conflict Demo**: Test stale `base_version` handling via `/field` conflict resolution UI.
20. **Audit Verification**: Confirm all movements and sync history persist across restarts.
