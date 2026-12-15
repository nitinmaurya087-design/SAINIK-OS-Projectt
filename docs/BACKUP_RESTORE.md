# SAINIK OS — Backup & Restore Guide

## 1. Safe SQLite Online Backup

```bash
TS=$(date +%Y%m%d_%H%M%S)
mkdir -p release/backups/sqlite_backup
backend/.venv/bin/python -c "
import sqlite3
src = sqlite3.connect('backend/sainik_os.db')
dst = sqlite3.connect('release/backups/sqlite_backup/sainik_os_${TS}.db')
src.backup(dst)
print('integrity:', dst.execute('PRAGMA integrity_check').fetchone()[0])
dst.close(); src.close()
"
```

## 2. Docker Volume Backup (Read-Only)

```bash
TS=$(date +%Y%m%d_%H%M%S)
mkdir -p release/backups/docker_volumes
docker run --rm -v sainikosproject_sainik_db_data:/data:ro -v "$(pwd)/release/backups/docker_volumes:/backup" alpine tar czf "/backup/sainik_db_data_${TS}.tar.gz" -C /data .
```

## 3. Uploaded Attachments Backup

```bash
TS=$(date +%Y%m%d_%H%M%S)
mkdir -p release/backups/attachments
tar czf "release/backups/attachments/uploads_${TS}.tar.gz" -C backend/uploads .
```

## 4. Non-Destructive Restore Verification

Always restore into a **separate temporary path**, never over the live database:

```bash
cp release/backups/sqlite_backup/sainik_os_<TIMESTAMP>.db /tmp/sainik_restore_test.db
backend/.venv/bin/python -c "
import sqlite3
c = sqlite3.connect('/tmp/sainik_restore_test.db')
print('integrity:', c.execute('PRAGMA integrity_check').fetchone()[0])
c.close()
"
```
