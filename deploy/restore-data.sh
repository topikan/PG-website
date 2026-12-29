#!/bin/bash
# Восстановить данные сайта из архивов, которые прислал бот. Запускать от root:
#   bash /opt/pg-site/app/deploy/restore-data.sh /root/copy
# В папке должны лежать pg-data-….zip (обязательно), pg-data-…-cheki-N.zip и pg-images-….zip (если есть).
# Нынешняя база не удаляется: она сохраняется в /var/backups/pg-site/before-restore-….
set -euo pipefail
SRC=${1:-}
DATA=${PG_DATA_DIR:-/var/lib/pg-site}
MEDIA=${PG_MEDIA_DIR:-/srv/pg-media/img}
BACK=${PG_BACKUP_DIR:-/var/backups/pg-site}
OWNER=${PG_OWNER:-pgsite}
[ "$(id -u)" = 0 ] || { echo "Запустите от root"; exit 1; }
[ -d "$SRC" ] || { echo "Укажите папку с архивами: bash restore-data.sh /root/copy"; exit 1; }
command -v 7z >/dev/null || { apt-get update -q; apt-get install -y -q p7zip-full; }
umask 077
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
read -rsp "Пароль копии: " PASS; echo
shopt -s nullglob
ALL=("$SRC"/pg-data-*.zip)
MAIN=""
for f in "${ALL[@]}"; do [[ $f == *-cheki-* ]] || MAIN=$f; done # самая свежая по дате в имени
[ -n "$MAIN" ] || { echo "В папке нет архива pg-data-….zip"; exit 1; }
echo "Беру $(basename "$MAIN")"
for f in "$MAIN" "${MAIN%.zip}"-cheki-*.zip "$SRC"/pg-images-*.zip; do
  7z x -y -bso0 -bsp0 -p"$PASS" -o"$TMP" "$f" || { echo "Не открылся $(basename "$f"): неверный пароль или файл повреждён"; exit 1; }
done
DB=$(find "$TMP" -name pg.db | head -1)
[ -n "$DB" ] || { echo "В архиве нет базы"; exit 1; }
node --no-warnings -e '
const { DatabaseSync } = require("node:sqlite");
const d = new DatabaseSync(process.argv[1], { readOnly: true });
if (d.prepare("PRAGMA integrity_check").get().integrity_check !== "ok") { console.error("База повреждена"); process.exit(1); }
console.log("В копии пользователей:", d.prepare("SELECT count(*) n FROM users").get().n + ", оплат:", d.prepare("SELECT count(*) n FROM payments").get().n);
' "$DB"
YES=${PG_YES:-}
[ -n "$YES" ] || read -rp "Заменить нынешнюю базу сайта на эту? Напишите да: " YES
[ "$YES" = "да" ] || { echo "Ничего не изменено."; exit 0; }
[ -n "${PG_NO_SERVICE:-}" ] || systemctl stop pg-site
if [ -f "$DATA/pg.db" ]; then
  OLD="$BACK/before-restore-$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$OLD"
  for f in "$DATA"/pg.db "$DATA"/pg.db-wal "$DATA"/pg.db-shm; do [ -f "$f" ] && mv "$f" "$OLD/"; done
  echo "Прежняя база: $OLD"
fi
install -m 600 "$DB" "$DATA/pg.db"
mkdir -p "$DATA/receipts" "$MEDIA"
find "$TMP" -path '*/receipts/*' -type f -exec install -m 600 -t "$DATA/receipts" {} +
find "$TMP" -path '*/img/*' -type f -exec install -m 644 -t "$MEDIA" {} +
chown -R "$OWNER:$OWNER" "$DATA" "$MEDIA"
[ -n "${PG_NO_SERVICE:-}" ] || systemctl start pg-site
echo "Готово. Данные восстановлены."
