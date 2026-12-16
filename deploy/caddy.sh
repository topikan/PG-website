#!/bin/bash
# Настройка Caddy. Без аргументов — сайт закрыт паролем (до запуска). С аргументом open — открыт всем.
set -euo pipefail
cd "$(dirname "$0")"
GATE_FILE=/etc/pg-site/gate
if [ "${1:-}" = "open" ]; then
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
  GATE="@gated not path /manifest.webmanifest /sw.js /icons/* /favicon.ico
	basicauth @gated {
		pg $(cat "$GATE_FILE")
	}"
  ROBOTS='X-Robots-Tag "noindex, nofollow"'
fi
python3 - "$GATE" "$ROBOTS" <<'PY'
import sys
t = open("Caddyfile.tpl").read()
t = t.replace("__GATE__", sys.argv[1]).replace("__ROBOTS__", sys.argv[2])
open("/etc/caddy/Caddyfile.new", "w").write(t)
PY
caddy validate --config /etc/caddy/Caddyfile.new --adapter caddyfile >/dev/null 2>&1 || { caddy validate --config /etc/caddy/Caddyfile.new --adapter caddyfile; exit 1; }
mv /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile
systemctl reload caddy
echo "Caddy обновлён."
