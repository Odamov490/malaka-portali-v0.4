#!/usr/bin/env bash
# Bazani zaxira nusxadan tiklaydi. Hozirgi baza o‘chirilmaydi, yoniga ko‘chiriladi.
#   sudo bash portal/deploy/restore.sh /var/backups/malaka/portal-....sqlite
set -Eeuo pipefail
DATA=/var/lib/malaka; COPY=${1:-}
[ "$(id -u)" = 0 ] || { echo "Buyruqni sudo bilan ishga tushiring."; exit 1; }
if [ ! -f "$COPY" ]; then
  echo "Nusxa faylini ko‘rsating. Mavjud nusxalar:"; ls -1t /var/backups/malaka; exit 1
fi
NODE_NO_WARNINGS=1 /opt/malaka/node/bin/node -e '
const { DatabaseSync } = require("node:sqlite");
const r = new DatabaseSync(process.argv[1], { readOnly: true }).prepare("PRAGMA integrity_check").get();
if (r.integrity_check !== "ok") { console.error("Nusxa buzilgan:", r.integrity_check); process.exit(1); }' "$COPY"
OLD=$DATA/tiklashdan-oldin-$(date +%Y%m%d-%H%M%S)
systemctl stop malaka.service
# Xatolik bo‘lsa ham xizmat to‘xtab qolmasin
trap 'systemctl start malaka.service' EXIT
mkdir -m 700 "$OLD"
# -wal va -shm fayllari ham ko‘chadi, aks holda eski yozuvlar yangi bazaga aralashadi
find $DATA -maxdepth 1 -name 'portal.sqlite*' -exec mv -t "$OLD" {} +
install -o malaka -g malaka -m 600 "$COPY" $DATA/portal.sqlite
echo "Tiklandi. Oldingi baza: $OLD"
