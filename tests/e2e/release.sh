#!/bin/sh
# The release exactly as Render makes it, in a clean copy: NODE_ENV=production, only PORT set, no dev packages.
#   sh tests/e2e/release.sh [port=10208]
set -eu
port=${1:-10208}; root=$(cd "$(dirname "$0")/../.." && pwd); dir=$(mktemp -d /tmp/cat-act-normal-release.XXXXXX); pid=
trap '[ -z "$pid" ] || kill "$pid" 2>/dev/null || true; rm -rf "$dir"' EXIT
tar -C "$root" --exclude=node_modules --exclude=dist --exclude=tests/artifacts -cf - . | tar -xf - -C "$dir"
cd "$dir"
clean() { env -i PATH="$PATH" HOME="$HOME" NODE_ENV=production PORT="$port" "$@"; }
t=$(date +%s); clean npm ci --no-fund --no-audit >install.log 2>&1 || { tail -20 install.log; exit 1; }
echo "npm ci         $(($(date +%s) - t)) s"
[ ! -d node_modules/vitest ] || { echo "dev packages were installed"; exit 1; }
t=$(date +%s); clean npm run build >build.log 2>&1 || { tail -20 build.log; exit 1; }
echo "npm run build  $(($(date +%s) - t)) s"
# exec, so that the signal below reaches npm itself and not a shell around it.
(exec env -i PATH="$PATH" HOME="$HOME" NODE_ENV=production PORT="$port" npm start) >start.log 2>&1 & pid=$!
i=0; until curl -sf "http://127.0.0.1:$port/health" >health.json 2>/dev/null; do i=$((i + 1)); [ $i -lt 50 ] || { cat start.log; exit 1; }; sleep 0.2; done
echo "health         $(cat health.json)"
curl -s "http://127.0.0.1:$port/" | grep -q '<canvas id="game">'
curl -sI -H 'Accept-Encoding: br' "http://127.0.0.1:$port/" | grep -qi '^content-type: text/html'
kill -TERM "$pid"; code=0; wait "$pid" || code=$?; pid=
echo "stopped        npm exit code $code; server log: $(tail -1 start.log)"
grep -q 'SIGTERM: shutting down' start.log
! curl -s "http://127.0.0.1:$port/health" || { echo "server survived SIGTERM"; exit 1; }
echo "RELEASE OK"
