#!/bin/bash
# Обновить сайт до последней версии из GitHub и перезапустить. Запускать от root: bash /opt/pg-site/app/deploy/deploy.sh
set -euo pipefail
APP=/opt/pg-site/app
as() { runuser -u pgsite -- env HOME=/opt/pg-site NEXT_TELEMETRY_DISABLED=1 "$@"; }
cd "$APP"
as git fetch --depth 1 origin main
as git reset --hard origin/main
as npm ci --no-audit --no-fund --loglevel=error
as npm run build
as cp -r public .next/standalone/
as cp -r .next/static .next/standalone/.next/
install -m 644 deploy/pg-site.service /etc/systemd/system/pg-site.service
systemctl daemon-reload
systemctl restart pg-site
for i in $(seq 1 20); do
  if curl -fsS -o /dev/null http://127.0.0.1:3000/api/content/; then echo "Готово: сайт обновлён и работает."; exit 0; fi
  sleep 1
done
echo "Сайт не отвечает. Последние строки журнала:"; journalctl -u pg-site -n 30 --no-pager; exit 1
