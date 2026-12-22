#!/bin/bash
set -euo pipefail
umask 077   # only your Mac account can read the backup

PG_BIN="$(brew --prefix libpq)/bin"
out="$HOME/DataRoomBackups/$(date +%Y-%m-%d_%H%M%S)"
mkdir -p "$out"

read -r -p "Project ref (the start of your Supabase URL): " ref
read -r -p "Session pooler host (ends in pooler.supabase.com): " host

echo "Backing up the database. Enter your database password."
"$PG_BIN/pg_dump" -h "$host" -p 5432 -U "postgres.$ref" -d postgres -W -Fc -f "$out/database.dump"
"$PG_BIN/pg_restore" --list "$out/database.dump" > /dev/null

echo "Backing up the files."
python3 "$(dirname "$0")/download_files.py" "https://$ref.supabase.co" "$out"
echo "Backup complete: $out"