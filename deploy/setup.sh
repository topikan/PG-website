#!/bin/bash
# Первая установка на сервер (один раз). Запускать от root.
set -euo pipefail
id pgsite >/dev/null 2>&1 || useradd --system --home-dir /opt/pg-site --create-home --shell /usr/sbin/nologin pgsite
install -d -o pgsite -g pgsite -m 700 /var/lib/pg-site
install -d -o pgsite -g pgsite -m 755 /srv/pg-media /srv/pg-media/img
install -d -m 700 /var/backups/pg-site
chown -R pgsite:pgsite /opt/pg-site
# git от имени root в папке сайта (её владелец — pgsite) не должен ругаться
git config --system --get-all safe.directory 2>/dev/null | grep -qx /opt/pg-site/app || git config --system --add safe.directory /opt/pg-site/app
cd /opt/pg-site/app
install -m 644 deploy/pg-site.service /etc/systemd/system/pg-site.service
install -m 644 deploy/pg-backup.service /etc/systemd/system/pg-backup.service
install -m 644 deploy/pg-backup.timer /etc/systemd/system/pg-backup.timer
install -m 644 deploy/pg-autodeploy.service /etc/systemd/system/pg-autodeploy.service
install -m 644 deploy/pg-autodeploy.timer /etc/systemd/system/pg-autodeploy.timer
systemctl daemon-reload
systemctl enable pg-site pg-backup.timer pg-autodeploy.timer
systemctl start pg-backup.timer
bash deploy/deploy.sh
bash deploy/caddy.sh
systemctl start pg-autodeploy.timer
[ -d .git ] && echo "Автообновление включено: сервер сам ставит новые версии с GitHub (проверка каждые 2 минуты)."
[ -d .git ] || echo "Сайт поставлен из архива: обновления с GitHub не подключены."
