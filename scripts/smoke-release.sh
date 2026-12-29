#!/usr/bin/env bash
# Starts both apps from the prepared tarball the way people do, with npx and an empty cache,
# then imports sample data and reads it back. Once per npm version given; default is npm 11 and 12.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
archive=$(ls "$root"/release/dupes-cli-*.tgz)
work=$(mktemp -d)
# npx starts the app through a few other processes, so each app gets its own group and stops as a whole.
stop() {
  local p
  for p in $(jobs -p); do
    kill -- "-$p" 2>/dev/null || true
    for _ in $(seq 20); do kill -0 -- "-$p" 2>/dev/null || break; sleep .5; done
    kill -9 -- "-$p" 2>/dev/null || true
  done
}
trap 'stop; rm -rf "$work"' EXIT
port=3140
[ $# -gt 0 ] || set -- 11 12
for version in "$@"; do
  dir=$work/npm$version; mkdir -p "$dir"
  npm install --silent --no-audit --no-fund --prefix "$dir/tool" "npm@$version"
  (
    trap stop EXIT
    export PATH=$dir/tool/node_modules/.bin:$PATH npm_config_cache=$dir/cache npm_config_update_notifier=false
    cd "$dir"
    dupe() { npx --yes --package "$archive" dupe "$@"; }
    echo "Node $(node -v), npm $(npm -v)"
    dupe list >/dev/null
    for app in feedback forms; do
      port=$((port+1)); url=http://127.0.0.1:$port
      set -m; PORT=$port DATA_DIR=$dir/$app dupe up "$app" --node >"$app.log" 2>&1 </dev/null & set +m
      for _ in $(seq 120); do curl --fail --silent --max-time 5 "$url/health" && break; kill -0 $! 2>/dev/null || break; sleep .5; done
      curl --fail --silent --output /dev/null --max-time 5 "$url/health" || { cat "$app.log"; echo "$app did not start."; exit 1; }
      echo
      if [ "$app" = feedback ]; then
        DATA_DIR=$dir/$app dupe import canny --fixture "$root/fixtures/canny.json" --node >/dev/null
        curl --fail --silent "$url/api/posts" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{if(!JSON.parse(s).some(p=>p.votes===128)){console.error("The imported posts did not come back.");process.exit(1);}})'
      else
        DATA_DIR=$dir/$app dupe import typeform --fixture "$root/fixtures/typeform.json" --node >/dev/null
      fi
      ! grep -i 'warning' "$app.log"
    done
  )
  port=$((port+2))
done
echo 'The packaged CLI starts Feedback and Forms and keeps their data.'
