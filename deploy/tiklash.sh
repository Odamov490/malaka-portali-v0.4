#!/usr/bin/env bash
# Bazani zaxira nusxadan tiklaydi. Hozirgi baza o‘chirilmaydi, yoniga ko‘chiriladi.
#   bash portal/deploy/tiklash.sh                    nusxalar ro‘yxati
#   bash portal/deploy/tiklash.sh portal-....sqlite  tiklash
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
if [ -z "${1:-}" ]; then docker compose exec -T backup ls -1t /app/backups; exit; fi
F=$(basename "$1")
docker compose exec -T backup node -e '
const { DatabaseSync } = require("node:sqlite");
if (new DatabaseSync(process.argv[1], { readOnly: true }).prepare("PRAGMA integrity_check").get().integrity_check !== "ok") throw new Error("Nusxa buzilgan");' "/app/backups/$F"
# Xatolik bo‘lsa ham portal to‘xtab qolmasin
trap 'docker compose up -d --wait' EXIT
docker compose stop portal backup
# -wal va -shm fayllari ham ko‘chadi, aks holda eski yozuvlar yangi bazaga aralashadi
docker compose run --rm --no-deps -T backup sh -ec 'O=/app/data/tiklashdan-oldin-$(date +%Y%m%d-%H%M%S); mkdir "$O"; mv /app/data/portal.sqlite* "$O"/; cp "/app/backups/$0" /app/data/portal.sqlite; echo "Tiklandi. Oldingi baza: $O"' "$F"
