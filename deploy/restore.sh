#!/bin/bash
# Восстановление сайта из полной резервной копии (её делает deploy/make-kit.sh) на НОВОМ чистом сервере Ubuntu 22.04/24.04.
#
#   1) В панели регистратора направьте домен (запись A, и для www тоже) на IP нового сервера.
#   2) Скопируйте архив на новый сервер и распакуйте:  tar xzf pg-site-kit-ГГГГ-ММ-ДД.tar.gz
#   3) Запустите от root из распакованной папки:      bash pg-site-kit-ГГГГ-ММ-ДД/restore.sh ВАШ-ДОМЕН.ru
#
# Что делает: ставит Node.js 22, Caddy и git; переносит код, базу, чеки, картинки и ключи; собирает и запускает сайт;
# получает HTTPS-сертификат на домен. Пользователи, подписки, оплаты, комментарии, тексты, вход в админку — как были.
# Аудио/видео после этого переносятся заново: админка → «Google Диск» (см. ВОССТАНОВЛЕНИЕ.md).
set -euo pipefail
KIT=$(cd "$(dirname "$0")" && pwd)
DOMAIN=${1:-}
DOMAIN=${DOMAIN#https://}
DOMAIN=${DOMAIN#http://}
DOMAIN=${DOMAIN%%/*}
[ "$(id -u)" = 0 ] || { echo "Запустите от root (sudo bash restore.sh домен)"; exit 1; }
[ -n "$DOMAIN" ] || { echo "Укажите домен: bash restore.sh gorodensky.net"; exit 1; }
[ -f "$KIT/data/pg.db" ] && [ -d "$KIT/code/src" ] || { echo "Это не папка резервной копии (нет data/pg.db или code/)"; exit 1; }
[ -d /opt/pg-site/app ] && { echo "На этом сервере сайт уже установлен (/opt/pg-site/app). Восстанавливайте на чистом сервере."; exit 1; }

echo "== 1/6 Программы (Node.js 22, Caddy, git)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q curl ca-certificates gnupg git python3 debian-keyring debian-archive-keyring apt-transport-https
if ! node -v 2>/dev/null | grep -qE '^v(2[2-9]|[3-9][0-9])'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
  apt-get install -y -q caddy
fi

echo "== 2/6 Пользователь и папки"
id pgsite >/dev/null 2>&1 || useradd --system --home-dir /opt/pg-site --create-home --shell /usr/sbin/nologin pgsite
install -d -o pgsite -g pgsite -m 700 /var/lib/pg-site
install -d -o pgsite -g pgsite -m 755 /srv/pg-media /srv/pg-media/img
install -d -m 700 /var/backups/pg-site /etc/pg-site

echo "== 3/6 Код, база, чеки, картинки"
cp -a "$KIT/code" /opt/pg-site/app
cp -a "$KIT/data/pg.db" /var/lib/pg-site/pg.db
[ -d "$KIT/data/receipts" ] && cp -a "$KIT/data/receipts" /var/lib/pg-site/receipts
[ -d "$KIT/media/img" ] && cp -a "$KIT/media/img/." /srv/pg-media/img/
chown -R pgsite:pgsite /opt/pg-site /var/lib/pg-site /srv/pg-media

echo "== 4/6 Ключи и адрес сайта"
for f in "$KIT"/etc/*; do [ -f "$f" ] && install -m 600 "$f" /etc/pg-site/; done
echo "$DOMAIN" > /etc/pg-site/domain
echo "SITE_URL=https://$DOMAIN" > /etc/pg-site/site.env
chmod 600 /etc/pg-site/domain /etc/pg-site/site.env

echo "== 5/6 Сборка и запуск (несколько минут)"
cd /opt/pg-site/app
bash deploy/setup.sh

echo "== 6/6 Проверка"
sleep 3
if curl -fsS -o /dev/null http://127.0.0.1:3000/api/content/; then echo "Сайт работает на сервере."; else echo "Сайт не отвечает: journalctl -u pg-site -n 50"; fi
cat <<EOF

Готово. Сайт: https://$DOMAIN (сертификат HTTPS появится, когда домен будет указывать на этот сервер).
Режим «закрыт паролем / открыт» и пароль — как были на старом сервере. Открыть: bash /opt/pg-site/app/deploy/caddy.sh open

Что проверить дальше (подробно — в ВОССТАНОВЛЕНИЕ.md):
 1) Хранилище аудио/видео: если старое хранилище (Timeweb S3) недоступно — создайте новое, впишите ключи в /etc/pg-site/s3.env,
    выполните: systemctl restart pg-site — и в админке «Google Диск» запустите перенос: недостающие файлы зальются заново.
 2) Почта: если домен новый — в /etc/pg-site/mail.env поменяйте MAIL_FROM на адрес нового домена и подтвердите домен в Resend.
 3) Telegram-бот работает сам (настройки — в базе).
EOF
