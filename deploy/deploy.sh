#!/bin/bash
# Обновить сайт до последней версии из GitHub. Запускать от root: bash /opt/pg-site/app/deploy/deploy.sh
# Новая версия собирается в стороне; работающий сайт меняется только после успешной сборки.
# Если после перезапуска сайт не отвечает — автоматически возвращается предыдущая версия.
main() {
  set -euo pipefail
  local APP=/opt/pg-site/app CUR=/opt/pg-site/current PREV=/opt/pg-site/previous
  exec 9>/run/pg-deploy.lock
  flock -n 9 || { echo "Обновление уже идёт."; return 0; }
  as() { runuser -u pgsite -- env HOME=/opt/pg-site NEXT_TELEMETRY_DISABLED=1 "$@"; }
  cd "$APP"
  local SHA
  if [ -d .git ]; then
    as git fetch -q --depth 1 origin main
    as git reset -q --hard origin/main
    SHA=$(as git rev-parse --short HEAD)
  else
    # сайт восстановлен из резервной копии (без GitHub) — собираем то, что лежит в папке
    SHA=$(cat KIT_VERSION 2>/dev/null || echo local)
  fi
  # адрес сайта для сборки (ссылки для поисковиков и соцсетей)
  local SITE_URL_ENV=""
  [ -f /etc/pg-site/site.env ] && SITE_URL_ENV=$(grep -E '^SITE_URL=' /etc/pg-site/site.env | head -1 || true)
  echo "Сборка версии $SHA…"
  as npm ci --no-audit --no-fund --loglevel=error
  as env $SITE_URL_ENV npm run build >/tmp/pg-build.log 2>&1 || { echo "Сборка не удалась, сайт не тронут:"; tail -30 /tmp/pg-build.log; return 1; }
  as cp -r public .next/standalone/
  as cp -r .next/static .next/standalone/.next/
  echo "$SHA $(date -u +%Y-%m-%dT%H:%M:%SZ)" | as tee .next/standalone/VERSION >/dev/null

  # подмена: старая версия — в previous, новая — в current
  rm -rf "$PREV" "$CUR.new"
  as cp -a .next/standalone "$CUR.new"
  [ -d "$CUR" ] && mv "$CUR" "$PREV"
  mv "$CUR.new" "$CUR"

  install -m 644 deploy/pg-site.service /etc/systemd/system/pg-site.service
  install -m 644 deploy/pg-autodeploy.service /etc/systemd/system/pg-autodeploy.service
  install -m 644 deploy/pg-autodeploy.timer /etc/systemd/system/pg-autodeploy.timer
  install -m 644 deploy/pg-backup.service /etc/systemd/system/pg-backup.service
  install -m 644 deploy/pg-backup.timer /etc/systemd/system/pg-backup.timer
  systemctl daemon-reload
  systemctl restart pg-site

  local ok=0
  for _ in $(seq 1 30); do
    if curl -fsS -o /dev/null http://127.0.0.1:3000/api/content/; then ok=1; break; fi
    sleep 1
  done
  if [ "$ok" != 1 ]; then
    echo "Новая версия не отвечает — возвращаю предыдущую."
    journalctl -u pg-site -n 20 --no-pager || true
    if [ -d "$PREV" ]; then
      rm -rf "$CUR"; mv "$PREV" "$CUR"
      systemctl restart pg-site
    fi
    return 1
  fi

  # настройки Caddy поменялись — применяем (режим «закрыт паролем / открыт» сохраняется)
  if ! cmp -s deploy/Caddyfile.tpl /etc/pg-site/Caddyfile.tpl.applied 2>/dev/null || ! cmp -s deploy/caddy.sh /etc/pg-site/caddy.sh.applied 2>/dev/null; then
    bash deploy/caddy.sh
  fi
  echo "Готово: сайт обновлён до версии $SHA и работает."
}
main "$@"
exit $?
