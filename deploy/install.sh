#!/usr/bin/env bash
# Malaka tekshiruvi portalini Ubuntu/Debian serverga o‘rnatadi yoki yangilaydi.
#   sudo bash portal/deploy/install.sh portal.misol.uz siz@misol.uz
# Qayta ishga tushirsa bo‘ladi: baza saqlanadi, yangilashdan oldin zaxira nusxa olinadi.
set -Eeuo pipefail

say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
die()  { printf '\n\033[31mTo‘xtadi: %s\033[0m\n' "$*" >&2; exit 1; }
trap 'printf "\n\033[31mXatolik: %s-qator. Yuqoridagi matnni nusxalab yuboring.\033[0m\n" "$LINENO" >&2' ERR

DOMAIN=${1:-}; EMAIL=${2:-}; PORT=${PORT:-18080}
BASE=/opt/malaka; DATA=/var/lib/malaka; BACKUPS=/var/backups/malaka
DB=$DATA/portal.sqlite
SRC=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)

[ "$(id -u)" = 0 ] || die "buyruqni sudo bilan ishga tushiring."
[[ $DOMAIN =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || die "birinchi bo‘lib domenni yozing, masalan portal.misol.uz (kichik harflar, https:// siz)."
[[ $EMAIL =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || die "ikkinchi bo‘lib email yozing. U administrator logini bo‘ladi."
command -v apt-get >/dev/null || die "bu o‘rnatuvchi faqat Ubuntu yoki Debian uchun."
[ -f "$SRC/backend/server.js" ] && [ -f "$SRC/frontend/index.html" ] || die "backend yoki frontend papkasi topilmadi. Zip faylni to‘liq oching."
case $(uname -m) in x86_64) ARCH=x64;; aarch64) ARCH=arm64;; *) die "protsessor turi qo‘llanmaydi: $(uname -m)";; esac

IP=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)
[ -n "$IP" ] || die "$DOMAIN hali hech qayerga ulanmagan. Domen boshqaruvida A yozuv qo‘shing, 10-30 daqiqa kutib, qayta urining."
echo "$DOMAIN manzili: $IP (serveringiz IP raqami bilan bir xil bo‘lishi kerak)"

say "1/6 Kerakli dasturlar"
# NEEDRESTART_SUSPEND: apt serverdagi boshqa xizmatlarni o‘zicha qayta ishga tushirmasin
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1
for P in /www/server/panel /usr/local/cpanel /usr/local/psa /usr/local/hestia /usr/local/vesta /usr/local/mgr5 /usr/local/fastpanel2 /usr/local/directadmin /usr/local/CyberCP; do
  [ ! -d $P ] || die "serverda boshqaruv paneli bor ($P). Sayt sozlamalarini panel yuritadi, shuning uchun hech narsa o‘zgartirilmadi. Panel nomini yozib yuboring."
done
apt-get update -q
apt-get install -yq curl xz-utils ca-certificates iproute2

# Band portlar egasiga qarab mavjud veb-server ishlatiladi, ikkinchisi o‘rnatilmaydi
LISTEN=$(ss -Hltnp '( sport = :80 or sport = :443 )')
OTHER=$(grep -vE '"(nginx|apache2)"' <<<"$LISTEN" | grep . || true)
[ -z "$OTHER" ] || die "80 yoki 443-portni boshqa dastur band qilgan. Mavjud saytlarga tegmaslik uchun hech narsa o‘zgartirilmadi: $OTHER"
WEB=nginx; ! grep -q '"apache2"' <<<"$LISTEN" || WEB=apache2
if [ $WEB = apache2 ] && grep -q '"nginx"' <<<"$LISTEN"; then die "serverda nginx va Apache birga ishlayapti. Hech narsa o‘zgartirilmadi, shu matnni yuboring."; fi
echo "Veb-server: $WEB"
if [ $WEB = nginx ]; then
  SITE=/etc/nginx/sites-available/malaka-portal; LINK=/etc/nginx/sites-enabled/malaka-portal
  command -v nginx >/dev/null || apt-get install -yq nginx
  apt-get install -yq certbot python3-certbot-nginx
  webtest() { nginx -t; }
  USED="server_name[^;]*[[:space:]]$DOMAIN[[:space:];]"
else
  SITE=/etc/apache2/sites-available/malaka-portal.conf; LINK=/etc/apache2/sites-enabled/malaka-portal.conf
  apt-get install -yq certbot python3-certbot-apache
  webtest() { apache2ctl configtest; }
  USED="Server(Name|Alias)[^#]*[[:space:]]$DOMAIN([[:space:]:]|\$)"
fi
webtest || die "$WEB sozlamalarida avvaldan xato bor, unga tegilmadi. Yuqoridagi matnni yuboring."
if [ $WEB = nginx ] && ! grep -Eq '^[[:space:]]*include[[:space:]]+/etc/nginx/sites-enabled/' /etc/nginx/nginx.conf; then
  die "nginx sites-enabled papkasini o‘qimaydi. Hech narsa o‘zgartirilmadi, /etc/nginx/nginx.conf faylini yuboring."
fi
if [ ! -e "$SITE" ] && grep -RqsE "$USED" /etc/$WEB/sites-enabled /etc/$WEB/conf.d /etc/$WEB/conf-enabled; then
  die "$DOMAIN $WEB sozlamalarida boshqa sayt uchun ishlatilgan. O‘sha sozlamani o‘chiring yoki boshqa subdomen tanlang."
fi
[ -e /etc/systemd/system/malaka.service ] || [ -z "$(ss -Hltn "sport = :$PORT")" ] || die "$PORT-port band. Buyruq oldiga PORT=18081 qo‘shib ko‘ring."

say "2/6 Node.js"
if [ ! -x $BASE/node/bin/node ]; then
  TMP=$(mktemp -d)
  curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt -o "$TMP/sums"
  FILE=$(awk -v s="linux-$ARCH.tar.xz" 'index($2, s) {print $2; exit}' "$TMP/sums")
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/$FILE" -o "$TMP/$FILE"
  (cd "$TMP" && grep " $FILE\$" sums | sha256sum -c -)
  mkdir -p $BASE; tar -xJf "$TMP/$FILE" -C $BASE; ln -sfn "$BASE/${FILE%.tar.xz}" $BASE/node
fi
$BASE/node/bin/node --version

NEW=1; [ ! -d "/etc/letsencrypt/live/$DOMAIN" ] || NEW=0

say "3/6 Portal fayllari"
id malaka >/dev/null 2>&1 || useradd --system --home-dir $DATA --shell /usr/sbin/nologin malaka
install -d -o malaka -g malaka -m 700 $DATA $BACKUPS
REL=$BASE/releases/$(date +%Y%m%d-%H%M%S); mkdir -p "$REL"
mkdir "$REL/backend"; cp -r "$SRC"/backend/{server.js,backup.js,package.json,core} "$REL/backend/"; cp -r "$SRC/frontend" "$REL/"
chown -R root:root "$REL"; chmod -R u=rwX,go=rX "$REL"
if [ -f $DB ]; then
  echo "Baza bor, avval zaxira nusxa olinadi."
  runuser -u malaka -- env DB_FILE=$DB NODE_NO_WARNINGS=1 $BASE/node/bin/node "$REL/backend/backup.js" $BACKUPS
fi
ln -sfn "$REL" $BASE/current

say "4/6 Avtomatik ishga tushish va kunlik zaxira nusxa"
HARD="User=malaka
Group=malaka
Environment=DB_FILE=$DB NODE_NO_WARNINGS=1
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$DATA $BACKUPS
UMask=0077"
cat > /etc/systemd/system/malaka.service <<S
[Unit]
Description=Malaka tekshiruvi portali
After=network.target
[Service]
$HARD
Environment=HOST=127.0.0.1 PORT=$PORT COOKIE_SECURE=1 TRUST_PROXY=1 ADMIN_EMAIL=$EMAIL
WorkingDirectory=$BASE/current/backend
ExecStart=$BASE/node/bin/node $BASE/current/backend/server.js
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
S
cat > /etc/systemd/system/malaka-backup.service <<S
[Unit]
Description=Malaka portali zaxira nusxasi
[Service]
Type=oneshot
$HARD
ExecStart=$BASE/node/bin/node $BASE/current/backend/backup.js $BACKUPS
# 30 kundan eski nusxalar o‘chiriladi
ExecStartPost=/usr/bin/find $BACKUPS -maxdepth 1 -name "portal-*.sqlite" -mtime +30 -delete
S
cat > /etc/systemd/system/malaka-backup.timer <<S
[Unit]
Description=Har kuni zaxira nusxa
[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true
[Install]
WantedBy=timers.target
S
systemctl daemon-reload
systemctl enable -q malaka.service malaka-backup.timer
systemctl restart malaka.service; systemctl start malaka-backup.timer
for i in $(seq 1 20); do curl -fs -o /dev/null "http://127.0.0.1:$PORT/" && break; [ "$i" -lt 20 ] || die "portal ishga tushmadi. Sababi: journalctl -u malaka -n 50"; sleep 1; done

say "5/6 Domen"
if [ ! -e "$SITE" ] && [ $WEB = nginx ]; then
  V6=""; [ ! -e /proc/net/if_inet6 ] || V6="listen [::]:80;"
  cat > "$SITE" <<S
server {
    listen 80;
    $V6
    server_name $DOMAIN;
    client_max_body_size 1m;
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$remote_addr;
    }
}
S
elif [ ! -e "$SITE" ]; then
  a2enmod -q proxy proxy_http
  cat > "$SITE" <<S
<VirtualHost *:80>
    ServerName $DOMAIN
    ProxyPreserveHost On
    ProxyPass /.well-known/acme-challenge/ !
    ProxyPass / http://127.0.0.1:$PORT/
    ProxyPassReverse / http://127.0.0.1:$PORT/
</VirtualHost>
S
fi
ln -sfn "$SITE" "$LINK"
# Sozlama xato bo‘lsa darhol qaytariladi, mavjud saytlar ishlashda davom etadi
webtest || { mv "$SITE" "$SITE.xato"; rm -f "$LINK"; die "yangi sozlama $WEB ga to‘g‘ri kelmadi va olib tashlandi. Mavjud saytlar ishlayapti. Yuqoridagi matnni yuboring."; }
systemctl enable -q $WEB; systemctl reload-or-restart $WEB
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi

say "6/6 HTTPS sertifikati"
certbot --${WEB%2} -n --agree-tos --redirect --keep-until-expiring -m "$EMAIL" -d "$DOMAIN" ||
  die "sertifikat olinmadi. Domen shu server IP raqamiga qaraganini va 80, 443-portlar ochiqligini tekshirib, shu buyruqni qayta bering. O‘rnatilgan narsalar saqlanadi."

say "Tayyor: https://$DOMAIN"
if [ $NEW = 1 ]; then
  journalctl -u malaka --no-pager -o cat | grep "Birinchi kirish" | tail -1 || true
  echo "Shu email va parol bilan kiring. Portal darhol yangi parol so‘raydi."
fi
echo "Zaxira nusxalar: $BACKUPS (har kuni 02:30, 30 kun saqlanadi)"
