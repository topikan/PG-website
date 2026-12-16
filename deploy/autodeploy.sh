#!/bin/bash
# Запускается таймером каждые 2 минуты: если на GitHub новая версия — обновляет сайт.
main() {
  set -euo pipefail
  cd /opt/pg-site/app
  g() { runuser -u pgsite -- env HOME=/opt/pg-site git "$@"; }
  g fetch -q --depth 1 origin main
  [ "$(g rev-parse HEAD)" = "$(g rev-parse origin/main)" ] && return 0
  g reset -q --hard origin/main
  bash deploy/deploy.sh
}
main "$@"
exit $?
