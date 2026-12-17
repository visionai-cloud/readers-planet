#!/bin/sh
# Nightly copy of the database, kept off Supabase (docs/OPERATIONS.md §Backups). Supabase Pro keeps its own daily
# backups for 7 days; this copy is for when the project itself is lost or locked.
#
#   DATABASE_URL=postgresql://… BACKUP_DIR=/var/backups/readers-planet KEEP_DAYS=14 infra/backup/db-backup.sh
#
# DATABASE_URL: a direct or session-pooler connection (pg_dump needs a session). Needs pg_dump 17 (the postgres:17
# image has it). Writes <dir>/readers-planet-<UTC time>.dump (custom format: `pg_restore` reads it), checks it can be
# read back, then deletes copies older than KEEP_DAYS. Exits non-zero on any failure, so cron mails it.
set -eu

: "${DATABASE_URL:?set DATABASE_URL}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/readers-planet}"
KEEP_DAYS="${KEEP_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
file="$BACKUP_DIR/readers-planet-$stamp.dump"
partial="$file.partial"
trap 'rm -f "$partial"' EXIT

# The app's schemas (Prisma migrations make all three): its tables in `public`, search functions in `app`, and the
# pg_trgm extension in `extensions` (a migration that adds an extension adds it here too). Not Supabase's own
# schemas, nor pg-boss's job tables (the worker rebuilds them). No owners or grants, so the copy restores into any
# Postgres 17: see docs/OPERATIONS.md for the restore command.
pg_dump --dbname="$DATABASE_URL" --format=custom --no-owner --no-privileges \
  --schema=public --schema=app --schema=extensions --extension=pg_trgm --file="$partial"
# A copy that can't be listed is no backup.
pg_restore --list "$partial" > /dev/null
mv "$partial" "$file"
echo "backup written: $file ($(du -h "$file" | cut -f1))"

find "$BACKUP_DIR" -name 'readers-planet-*.dump' -type f -mtime +"$KEEP_DAYS" -print -delete
