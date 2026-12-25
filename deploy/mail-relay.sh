#!/usr/bin/env bash
# Запасная почта: ставится на ОТДЕЛЬНЫЙ VPS (не на сервер сайта).
# Сайт по HTTPS передаёт письмо сюда, а этот сервер отправляет его через ящик на Beget.
# Чужой запрос не пройдёт: нужен секретный ключ, а сайт проверяет сертификат этого сервера.
#   bash mail-relay.sh          — установить или обновить, в конце выдаст строку подключения для сайта
#   bash mail-relay.sh remove   — убрать
set -euo pipefail
D=/etc/pg-relay; BIN=/usr/local/lib/pg-relay.py; UNIT=/etc/systemd/system/pg-relay.service
[ "$(id -u)" = 0 ] || { echo "Запустите от root"; exit 1; }
if [ "${1:-}" = remove ]; then
  systemctl disable --now pg-relay 2>/dev/null || true
  rm -rf "$D" "$BIN" "$UNIT"; systemctl daemon-reload; echo "Убрано."; exit 0
fi
[ -d /opt/pg-site ] && { echo "Это сервер сайта. Скрипт нужен на другом VPS."; exit 1; }
command -v openssl >/dev/null || { apt-get update -qq; apt-get install -y -qq openssl; }
id pg-relay >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin pg-relay
install -d -m 750 -o root -g pg-relay "$D"

read -rp "Почтовый ящик [mail@gorodensky.net]: " BOX; BOX=${BOX:-mail@gorodensky.net}
read -rsp "Пароль от этого ящика на Beget (ввод не виден): " PASS; echo
[ -n "$PASS" ] || { echo "Пустой пароль"; exit 1; }
PORT=${RELAY_PORT:-8443}
if [ -z "${RELAY_TEST:-}" ] && ! systemctl is-active -q pg-relay && ss -ltn | grep -q ":$PORT "; then echo "Порт $PORT занят. Запустите так: RELAY_PORT=9443 bash mail-relay.sh"; exit 1; fi

if [ ! -s "$D/cert.pem" ]; then
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 -subj "/CN=pg-relay" -keyout "$D/key.pem" -out "$D/cert.pem" 2>/dev/null
fi
[ -s "$D/token" ] || openssl rand -hex 32 > "$D/token"
umask 077
printf '%s' "$BOX" > "$D/box"; printf '%s' "$PASS" > "$D/pass"; printf '%s' "$PORT" > "$D/port"
chown root:pg-relay "$D"/*; chmod 640 "$D"/*

cat > "$BIN" <<'PY'
import hmac, json, smtplib, ssl, sys, threading, time
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

D = "/etc/pg-relay/"
read = lambda n: open(D + n, encoding="utf-8").read().strip()
TOKEN, BOX, PORT = read("token"), read("box"), int(read("port"))
PASS = open(D + "pass", encoding="utf-8").read()
MAX = 300_000
DAY = 500  # предохранитель: больше писем в сутки не отправляем
sent, lock = [], threading.Lock()

def smtp():
    err = None
    for port in (465, 2525):
        try:
            if port == 465:
                s = smtplib.SMTP_SSL("smtp.beget.com", port, timeout=12, context=ssl.create_default_context())
            else:
                s = smtplib.SMTP("smtp.beget.com", port, timeout=12)
                s.starttls(context=ssl.create_default_context())
            s.login(BOX, PASS)
            return s
        except smtplib.SMTPAuthenticationError:
            raise
        except Exception as e:
            err = e
    raise err

def clean(v, n):
    v = str(v or "")
    if len(v) > n or "\r" in v or "\n" in v:
        raise ValueError("bad field")
    return v

class H(BaseHTTPRequestHandler):
    timeout = 20
    def answer(self, code, text):
        b = json.dumps({"r": text}).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)
    def do_POST(self):
        if not hmac.compare_digest((self.headers.get("Authorization") or "").encode(), ("Bearer " + TOKEN).encode()):
            return self.answer(403, "no")
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if not 0 < n <= MAX:
                return self.answer(413, "size")
            d = json.loads(self.rfile.read(n))
            m = EmailMessage()
            to = clean(d["to"], 254)
            if to.count("@") != 1 or any(c in to for c in " ,;<>"):
                raise ValueError("bad to")
            m["From"] = formataddr((clean(d.get("name"), 100), BOX))
            m["To"] = to
            m["Subject"] = clean(d["subject"], 300)
            m["Date"] = formatdate()
            m["Message-ID"] = make_msgid(domain=BOX.split("@")[1])
            for k, v in (d.get("headers") or {}).items():
                if k in ("List-Unsubscribe", "List-Unsubscribe-Post"):
                    m[k] = clean(v, 600)
            m.set_content(str(d["text"]))
            m.add_alternative(str(d["html"]), subtype="html")
        except Exception:
            return self.answer(400, "bad")
        now = time.time()
        with lock:
            sent[:] = [t for t in sent if now - t < 86400]
            if len(sent) >= DAY:
                return self.answer(429, "limit")
            sent.append(now)
        try:
            s = smtp()
            try:
                s.send_message(m)
            finally:
                try: s.quit()
                except Exception: pass
        except Exception as e:
            print("не отправлено:", type(e).__name__, getattr(e, "smtp_code", ""), flush=True)
            return self.answer(502, type(e).__name__)
        print("отправлено", flush=True)
        self.answer(200, "ok")
    def log_message(self, *a):
        pass

class S(ThreadingHTTPServer):
    daemon_threads = True
    # рукопожатие TLS — в потоке запроса: молчащий гость не вешает остальных
    def finish_request(self, request, addr):
        request.settimeout(15)
        with ctx.wrap_socket(request, server_side=True) as t:
            self.RequestHandlerClass(t, addr, self)
    def handle_error(self, request, addr):
        pass

if __name__ == "__main__":
    if sys.argv[1:] == ["check"]:
        try:
            smtp().quit(); print("Вход в почту: работает")
        except smtplib.SMTPAuthenticationError:
            print("Вход в почту: НЕВЕРНЫЙ ящик или пароль"); sys.exit(1)
        except Exception as e:
            print("Вход в почту: ошибка", type(e).__name__); sys.exit(1)
        sys.exit(0)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.load_cert_chain(D + "cert.pem", D + "key.pem")
    S(("0.0.0.0", PORT), H).serve_forever()
PY
chmod 644 "$BIN"
python3 "$BIN" check || { echo "Запустите скрипт ещё раз с верными данными."; exit 1; }
[ -n "${RELAY_TEST:-}" ] && exit 0

cat > "$UNIT" <<'EOF'
[Unit]
Description=Запасная почта сайта
After=network-online.target
Wants=network-online.target
[Service]
User=pg-relay
ExecStart=/usr/bin/python3 /usr/local/lib/pg-relay.py
Restart=always
RestartSec=5
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload; systemctl enable -q pg-relay; systemctl restart pg-relay; sleep 1
systemctl is-active -q pg-relay || { echo "Не запустилось:"; journalctl -u pg-relay -n 15 --no-pager; exit 1; }
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow "$PORT/tcp" >/dev/null; fi
IP=$(ip -4 route get 1.1.1.1 | grep -oP 'src \K\S+')
case "$IP" in 10.*|192.168.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*|100.*) IP=$(curl -4 -s -m 10 https://api.ipify.org);; esac
STR=$(printf '{"h":"%s","p":%s,"k":"%s","c":"%s"}' "$IP" "$PORT" "$(cat "$D/token")" "$(grep -v -- ----- "$D/cert.pem" | tr -d '\n')" | base64 -w0)
echo; echo "Готово. Строка подключения для сайта (это секрет, никому не показывайте):"; echo; echo "$STR"; echo
