#!/bin/bash
# Полная резервная копия сайта «всё в одном»: код + база + чеки + картинки + ключи сервера + инструкция.
# Из неё сайт поднимается на любом новом сервере и домене (deploy/restore.sh внутри копии).
# Аудио и видео сюда не входят (гигабайты) — после восстановления их заново переносит «Google Диск» в админке.
#
# Запуск на сервере от root:   bash /opt/pg-site/app/deploy/make-kit.sh
# Результат: /root/pg-site-kit-ГГГГ-ММ-ДД.tar.gz (только для root). В нём ключи — храните зашифрованным!
set -euo pipefail
APP=${PG_KIT_APP:-/opt/pg-site/app}
DATA=${PG_KIT_DATA:-/var/lib/pg-site}
MEDIA=${PG_KIT_MEDIA:-/srv/pg-media/img}
ETC=${PG_KIT_ETC:-/etc/pg-site}
OUTDIR=${PG_KIT_OUT:-/root}
D=$(date +%F)
W=$(mktemp -d "$OUTDIR/pg-kit.XXXXXX")
trap 'rm -rf "$W"' EXIT
K="$W/pg-site-kit-$D"
mkdir -p "$K/code" "$K/data" "$K/media" "$K/etc"

# код — ровно то, что сейчас работает на сервере
if [ -d "$APP/.git" ]; then
  git -C "$APP" archive HEAD | tar -x -C "$K/code"
  git -C "$APP" rev-parse --short HEAD > "$K/code/KIT_VERSION"
else
  tar -C "$APP" --exclude=node_modules --exclude=.next -cf - . | tar -x -C "$K/code"
fi

# база — целостная копия без остановки сайта
node --no-warnings -e '
const { DatabaseSync } = require("node:sqlite");
new DatabaseSync(process.argv[1]).exec("VACUUM INTO \x27" + process.argv[2].replace(/\x27/g, "\x27\x27") + "\x27");
' "$DATA/pg.db" "$K/data/pg.db"
[ -d "$DATA/receipts" ] && cp -a "$DATA/receipts" "$K/data/receipts"
[ -d "$MEDIA" ] && cp -a "$MEDIA" "$K/media/img"

# ключи и настройки сервера: почта, хранилище, пароль закрытого сайта, режим, домен
for f in "$ETC"/*; do
  case "$(basename "$f")" in *.applied) continue ;; esac
  [ -f "$f" ] && cp -a "$f" "$K/etc/"
done

cp "$K/code/deploy/restore.sh" "$K/restore.sh"
cp "$K/code/deploy/RESTORE.md" "$K/ВОССТАНОВЛЕНИЕ.md"
chmod -R go-rwx "$K"
OUT="$OUTDIR/pg-site-kit-$D.tar.gz"
tar -C "$W" -czf "$OUT" "pg-site-kit-$D"
chmod 600 "$OUT"
echo "Готово: $OUT ($(du -h "$OUT" | cut -f1))"
echo "Забрать к себе (на своём компьютере, в PowerShell):"
echo "  scp root@$(hostname -I | awk '{print $1}'):$OUT C:\\pg-backup\\"
echo "Внутри ключи от хранилища и почты — сразу запакуйте в 7-Zip с паролем."
