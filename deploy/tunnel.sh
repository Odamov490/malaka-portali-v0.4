#!/usr/bin/env bash
# Portalni mavjud Cloudflare Tunnel’ga qo‘shadi. Boshqa saytlarning qatorlari o‘zgarmaydi.
#   bash portal/deploy/tunnel.sh ppk.misol.uz
# DNS yozuvi Cloudflare sahifasida qo‘lda qo‘shilgan bo‘lsa: ... ppk.misol.uz --dns-tayyor
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
HOST=${1:-}; CFG=${CFG:-/etc/cloudflared/config.yml}
die() { echo "To‘xtadi: $*" >&2; exit 1; }
[[ $HOST =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || die "domenni yozing, masalan ppk.misol.uz"
[ -f "$CFG" ] || die "$CFG topilmadi."
[ -f .env ] || die "avval deploy/ornat.sh ni ishga tushiring."
. ./.env; URL=http://127.0.0.1:$PORTAL_PORT
curl -fs -o /dev/null "$URL/" || die "portal $URL da javob bermayapti."
ID=$(awk '$1=="tunnel:"{gsub(/["\047]/,"",$2); print $2; exit}' "$CFG"); [ -n "$ID" ] || die "$CFG ichida tunnel: qatori yo‘q."

if ! grep -Eq "hostname:[[:space:]]*[\"']?$HOST[\"']?[[:space:]]*\$" "$CFG"; then
  NEW=$(mktemp --suffix=.yml); trap 'rm -f "$NEW"' EXIT
  # Yangi qoida oxirgi 404 qoidasidan oldin turishi shart
  awk -v h="$HOST" -v u="$URL" '!d && /^[[:space:]]*-[[:space:]]*service:[[:space:]]*["\047]?http_status:404/ {
    i=$0; sub(/-.*/, "", i); print i "- hostname: " h; print i "  service: " u; d=1 } { print } END { exit !d }' "$CFG" > "$NEW" ||
    die "$CFG ichida http_status:404 qatori topilmadi. Hech narsa o‘zgartirilmadi."
  cloudflared tunnel --config "$NEW" ingress validate || die "yangi sozlama tekshiruvdan o‘tmadi. Hech narsa o‘zgartirilmadi."
  # Avval DNS: xato bo‘lsa, ishlab turgan tunnelga hali tegilmagan bo‘ladi
  if [ "${2:-}" != --dns-tayyor ]; then
    cloudflared tunnel --config "$CFG" route dns "$ID" "$HOST" ||
      die "DNS yozuvi qo‘shilmadi, tunnel o‘zgarmadi. Cloudflare DNS sahifasida $HOST uchun eski yozuv bo‘lsa o‘chirib, CNAME qo‘shing: $ID.cfargotunnel.com (Proxied). Keyin shu buyruqni oxiriga --dns-tayyor qo‘shib qayta bering."
  fi
  BAK=$CFG.$(date +%Y%m%d-%H%M%S); cp -p "$CFG" "$BAK"; echo "Eski sozlama nusxasi: $BAK"
  cat "$NEW" > "$CFG"
  echo "Tunnel qayta ishga tushmoqda, barcha saytlar bir necha soniya uziladi."
  if ! systemctl restart cloudflared || ! sleep 5 || ! systemctl is-active -q cloudflared; then
    cat "$BAK" > "$CFG"; systemctl restart cloudflared || true
    die "tunnel yangi sozlama bilan ishlamadi, eskisi qaytarildi. Ko‘rish: journalctl -u cloudflared -n 30"
  fi
fi
for i in $(seq 1 12); do curl -fs -m 10 -o /dev/null "https://$HOST/" && { echo "Tayyor: https://$HOST"; exit 0; }; sleep 5; done
echo "Tunnel sozlandi, lekin https://$HOST hali ochilmadi. DNS 5-10 daqiqa kechikishi mumkin, brauzerda tekshirib ko‘ring."
