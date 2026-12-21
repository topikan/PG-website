#!/bin/bash
# Настройка Caddy.
#   bash caddy.sh          — применить настройки в текущем режиме (по умолчанию сайт закрыт паролем)
#   bash caddy.sh open     — открыть сайт для всех (запуск)
#   bash caddy.sh close    — снова закрыть паролем
#   bash caddy.sh newpass  — сменить пароль закрытого сайта
set -euo pipefail
cd "$(dirname "$0")"
install -d -m 700 /etc/pg-site
GATE_FILE=/etc/pg-site/gate
MODE_FILE=/etc/pg-site/mode
case "${1:-}" in
  open) echo open > "$MODE_FILE" ;;
  close|newpass) echo closed > "$MODE_FILE" ;;
esac
MODE=$(cat "$MODE_FILE" 2>/dev/null || echo closed)
if [ "$MODE" = "open" ]; then
  GATE=""
  ROBOTS=""
else
  if [ ! -s "$GATE_FILE" ] || [ "${1:-}" = "newpass" ]; then
    echo "Пароль, которым будет закрыт сайт до запуска (логин — pg):"
    HASH=$(caddy hash-password)
    install -d -m 700 /etc/pg-site
    echo "$HASH" > "$GATE_FILE"
    chmod 600 "$GATE_FILE"
  fi
  # иконка и сервис-воркер — без пароля: иначе браузер не может прочитать манифест и не предлагает установить иконку ПГ
  GATE="@gated not path /manifest.webmanifest /sw.js /icons/* /favicon.ico /api/version/
	basicauth @gated {
		pg $(cat "$GATE_FILE")
	}"
  ROBOTS='X-Robots-Tag "noindex, nofollow"'
fi
# домен сайта: /etc/pg-site/domain (при переезде на новый домен — вписать туда, см. deploy/restore.sh)
DOMAIN=$(tr -d ' \n\r' < /etc/pg-site/domain 2>/dev/null || true)
DOMAIN=${DOMAIN:-gorodensky.net}
python3 - "$GATE" "$ROBOTS" "$DOMAIN" <<'PY'
import sys
t = open("Caddyfile.tpl").read()
t = t.replace("__GATE__", sys.argv[1]).replace("__ROBOTS__", sys.argv[2]).replace("__DOMAIN__", sys.argv[3])
open("/etc/caddy/Caddyfile.new", "w").write(t)
PY
caddy validate --config /etc/caddy/Caddyfile.new --adapter caddyfile >/dev/null 2>&1 || { caddy validate --config /etc/caddy/Caddyfile.new --adapter caddyfile; exit 1; }
mv /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile
systemctl reload caddy
cp Caddyfile.tpl /etc/pg-site/Caddyfile.tpl.applied
cp caddy.sh /etc/pg-site/caddy.sh.applied
echo "Caddy обновлён (режим: $([ "$MODE" = open ] && echo 'сайт открыт' || echo 'закрыт паролем'))."
