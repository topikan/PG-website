#!/bin/bash
# Поставить сайт с нуля на НОВЫЙ чистый сервер (Ubuntu 22.04 или 24.04) из архивов бота. Запускать от root:
#   bash install.sh /root/copy
# В папке: pg-site-….zip (рабочая копия, обязательно), pg-data-….zip и pg-images-….zip.
# Перед запуском домен (A-записи для самого домена и для www) должен указывать на этот сервер.
set -euo pipefail
SRC=${1:-}
[ "$(id -u)" = 0 ] || { echo "Запустите от root"; exit 1; }
[ -d "$SRC" ] || { echo "Укажите папку с архивами: bash install.sh /root/copy"; exit 1; }
[ -e /opt/pg-site/app ] && { echo "Сайт на этом сервере уже есть. Вернуть только данные: bash /opt/pg-site/app/deploy/restore-data.sh $SRC"; exit 1; }
shopt -s nullglob
CODE=""; for f in "$SRC"/pg-site-*.zip; do CODE=$f; done
DATA=""; for f in "$SRC"/pg-data-*.zip; do DATA=$f; done
[ -n "$CODE" ] || { echo "Нет рабочей копии pg-site-….zip"; exit 1; }
if [ -z "$DATA" ]; then
  read -rp "Нет архива pg-data: сайт будет пустым, без людей и оплат. Продолжить? Напишите да: " A
  [ "$A" = "да" ] || exit 0
fi

echo "== 1/5 Адрес и ключи (Enter — пропустить, вписать можно потом)"
read -rp "Домен [gorodensky.net]: " DOMAIN
DOMAIN=${DOMAIN:-gorodensky.net}; DOMAIN=${DOMAIN#http*://}; DOMAIN=${DOMAIN%%/*}
[[ $DOMAIN =~ ^[a-z0-9.-]+\.[a-z0-9-]+$ ]] || { echo "Это не похоже на домен: $DOMAIN"; exit 1; }
read -rp "Хранилище S3, адрес [https://s3.twcstorage.ru]: " S3E; S3E=${S3E:-https://s3.twcstorage.ru}
read -rp "S3, регион [ru-1]: " S3R; S3R=${S3R:-ru-1}
read -rp "S3, имя хранилища (bucket): " S3B
read -rp "S3, Access Key: " S3A
read -rsp "S3, Secret Key (ввод не виден): " S3S; echo
read -rsp "Ключ Resend для писем (ввод не виден): " MAILK; echo
install -d -m 700 /etc/pg-site
echo "$DOMAIN" > /etc/pg-site/domain
echo "SITE_URL=https://$DOMAIN" > /etc/pg-site/site.env
echo open > /etc/pg-site/mode
(
  umask 077
  printf 'S3_ENDPOINT=%s\nS3_REGION=%s\nS3_BUCKET=%s\nS3_ACCESS_KEY=%s\nS3_SECRET_KEY=%s\n' "$S3E" "$S3R" "$S3B" "$S3A" "$S3S" > /etc/pg-site/s3.env
  printf 'MAIL_API=resend\nMAIL_API_KEY=%s\nMAIL_FROM=mail@%s\n' "$MAILK" "$DOMAIN" > /etc/pg-site/mail.env
)

echo "== 2/5 Программы"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q curl ca-certificates gnupg git python3 p7zip-full debian-keyring debian-archive-keyring apt-transport-https
if ! node -v 2>/dev/null | grep -qE '^v(2[2-9]|[3-9][0-9])\.'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
  apt-get install -y -q caddy
fi

echo "== 3/5 Код"
id pgsite >/dev/null 2>&1 || useradd --system --home-dir /opt/pg-site --create-home --shell /usr/sbin/nologin pgsite
TMP=$(mktemp -d)
7z x -y -bso0 -bsp0 -o"$TMP" "$CODE"
mv "$TMP"/pg-site-* /opt/pg-site/app
rm -rf "$TMP"
install -d -o pgsite -g pgsite -m 700 /var/lib/pg-site
install -d -o pgsite -g pgsite -m 755 /srv/pg-media /srv/pg-media/img
install -d -m 700 /var/backups/pg-site

if [ -n "$DATA" ]; then
  echo "== 4/5 Люди, оплаты, тексты, картинки"
  until PG_NO_SERVICE=1 PG_YES=да bash /opt/pg-site/app/deploy/restore-data.sh "$SRC"; do echo "Ещё раз (Ctrl+C — прервать)."; done
fi

echo "== 5/5 Сборка и запуск, несколько минут"
bash /opt/pg-site/app/deploy/setup.sh
cat <<EOF

Готово: https://$DOMAIN
Замок HTTPS появится сам, когда домен будет указывать на этот сервер.
Вход в админку прежний: https://$DOMAIN/admin/
EOF
[ -n "$DATA" ] || echo "Создать вход в админку: cd /opt/pg-site/app && PG_DATA_DIR=/var/lib/pg-site node scripts/admin.mjs set логин author"
