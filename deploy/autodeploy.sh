#!/bin/bash
# Запускается таймером каждые 2 минуты: если на GitHub новая версия — обновляет сайт.
main() {
  set -euo pipefail
  cd /opt/pg-site/app
  runuser -u pgsite -- env HOME=/opt/pg-site git fetch -q --depth 1 origin main
  [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && return 0
  runuser -u pgsite -- env HOME=/opt/pg-site git reset -q --hard origin/main
  bash deploy/deploy.sh
}
main "$@"
exit $?
