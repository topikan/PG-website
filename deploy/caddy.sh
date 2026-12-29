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
  # адреса закрытого режима после открытия ведут на главную
  GATE="@old path /vhod /vhod/ /enter /enter/ /soon /soon/ /soon/index.html
	redir @old / 302"
  ROBOTS=""
else
  if [ ! -s "$GATE_FILE" ] || [ "${1:-}" = "newpass" ]; then
    echo "Пароль, которым будет закрыт сайт до запуска (логин — pg):"
    HASH=$(caddy hash-password)
    install -d -m 700 /etc/pg-site
    echo "$HASH" > "$GATE_FILE"
    chmod 600 "$GATE_FILE"
  fi
  # Секрет для «своих»: после пароля браузер получает cookie на 30 дней и видит сайт вместо таймера.
  # (Одного пароля мало: телефоны не присылают его к каждой странице — человек снова попадал на таймер.)
  COOKIE_FILE=/etc/pg-site/gate-cookie
  if [ ! -s "$COOKIE_FILE" ] || [ "${1:-}" = "newpass" ]; then
    head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n' > "$COOKIE_FILE"
    chmod 600 "$COOKIE_FILE"
  fi
  KEY=$(cat "$COOKIE_FILE")
  # /vhod/ спрашивает пароль. Старый адрес /enter ведёт туда же (его мог запомнить браузер).
  # Без cookie: на любой странице — таймер; иконка, сервис-воркер и картинки таймера — без пароля.
  GATE="@enter path /vhod /vhod/ /enter /enter/
	handle @enter {
		route {
			basicauth {
				pg $(cat "$GATE_FILE")
			}
			header Set-Cookie \"pg_gate=$KEY; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax\"
			header Cache-Control no-store
			redir * / 302
		}
	}
	@closedapi {
		path /api/* /media/*
		not path /api/version/
		not header_regexp Cookie pg_gate=$KEY
	}
	handle @closedapi {
		respond 403
	}
	@closed {
		not path /soon/* /brand/* /manifest.webmanifest /sw.js /icons/* /favicon.ico /api/version/
		not header_regexp Cookie pg_gate=$KEY
	}
	handle @closed {
		header Cache-Control no-store
		rewrite * /soon/index.html
		reverse_proxy 127.0.0.1:3000 {
			header_down -Cache-Control
		}
	}"
  ROBOTS='X-Robots-Tag "noindex, nofollow"'
fi
# домен сайта: /etc/pg-site/domain (при переезде на новый домен — вписать туда, см. deploy/install.sh)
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
