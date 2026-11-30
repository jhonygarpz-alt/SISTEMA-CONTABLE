#!/usr/bin/env bash
# Respaldo completo de PostgreSQL (incluye archivos si STORAGE_DRIVER=db).
# Uso: DATABASE_URL=... npm run backup   → backups/optima-AAAAMMDD-HHMM.dump
set -euo pipefail
: "${DATABASE_URL:?Defina DATABASE_URL}"
mkdir -p backups
FILE="backups/optima-$(date +%Y%m%d-%H%M).dump"
pg_dump --format=custom --no-owner --dbname="${DATABASE_URL%%\?*}" --file="$FILE"
echo "✓ Respaldo generado: $FILE"
echo "  Restaurar con: pg_restore --clean --no-owner --dbname=\"\$DATABASE_URL\" $FILE"
