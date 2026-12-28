#!/usr/bin/env bash
# Portalni Docker’da ishga tushiradi va gitdan avtomatik yangilanishni yoqadi. Boshqa loyihalarga tegmaydi.
#   bash portal/deploy/ornat.sh siz@misol.uz
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
die() { echo "To‘xtadi: $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "root sifatida ishga tushiring."
docker compose version >/dev/null 2>&1 || die "docker compose topilmadi."

if [ ! -f .env ]; then
  [[ ${1:-} =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || die "email yozing, u administrator logini bo‘ladi: bash portal/deploy/ornat.sh siz@misol.uz"
  PORT=${PORTAL_PORT:-4020}
  [ -z "$(ss -Hltn "sport = :$PORT")" ] || die "$PORT-port band. Boshqasini bering: PORTAL_PORT=4021 bash portal/deploy/ornat.sh $1"
  printf 'ADMIN_EMAIL=%s\nPORTAL_PORT=%s\n' "$1" "$PORT" > .env
fi
docker compose up -d --build --wait || { docker compose logs --tail 30; die "portal ishga tushmadi. Yuqoridagi matnni yuboring."; }

# Yangilash har 2 daqiqada tekshiriladi. Crontab’dagi mavjud qatorlar o‘zgarmaydi.
if git rev-parse --git-dir >/dev/null 2>&1; then
  git rev-parse HEAD > "$(git rev-parse --absolute-git-dir)/malaka-joylangan"
  LINE="*/2 * * * * bash $PWD/deploy/yangila.sh >> /var/log/malaka-yangilash.log 2>&1"
  OLD=$(crontab -l 2>/dev/null || true)
  grep -qF "$PWD/deploy/yangila.sh" <<<"$OLD" || printf '%s\n' ${OLD:+"$OLD"} "$LINE" | crontab -
  echo "Avtomatik yangilanish yoqildi."
else
  echo "Bu papka gitdan olinmagan, avtomatik yangilanish yoqilmadi."
fi
. ./.env
echo; echo "Portal ishlayapti: http://127.0.0.1:$PORTAL_PORT (hozircha faqat server ichida)"
docker compose logs --no-log-prefix portal | grep "Birinchi kirish" | tail -1 || true
