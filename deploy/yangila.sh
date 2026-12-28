#!/usr/bin/env bash
# Gitda yangi kod bo‘lsa, portalni yangilaydi. Cron har 2 daqiqada chaqiradi.
# Yangi kod yig‘ilmasa, eski versiya ishlashda davom etadi va keyingi safar yana urinib ko‘riladi.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
GIT=$(git rev-parse --absolute-git-dir); MARK=$GIT/malaka-joylangan
exec 9>"$GIT/malaka-qulf"; flock -n 9 || exit 0
git fetch -q
NEW=$(git rev-parse '@{upstream}')
[ "$NEW" != "$(cat "$MARK" 2>/dev/null || true)" ] || exit 0
echo "$(date '+%F %T') yangilanmoqda: ${NEW:0:8}"
git merge -q --ff-only "$NEW"
docker compose build -q
docker compose exec -T backup node backup.js /app/backups || echo "Ogohlantirish: yangilashdan oldingi nusxa olinmadi"
docker compose up -d --wait
echo "$NEW" > "$MARK"
docker image prune -f --filter label=uz.malaka=portal >/dev/null
echo "$(date '+%F %T') tayyor"
