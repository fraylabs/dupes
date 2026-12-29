#!/usr/bin/env bash
# Installs the prepared tarball in an empty folder and starts both apps from it.
set -euo pipefail
archive=$(ls "$(cd "$(dirname "$0")/.." && pwd)"/release/dupes-cli-*.tgz)
work=$(mktemp -d); trap 'kill $(jobs -p) 2>/dev/null || true; rm -rf "$work"' EXIT
cd "$work"
npm init -y >/dev/null
npm install --no-audit --no-fund "$archive"
node_modules/.bin/dupe list
port=3140
for app in feedback forms; do
  port=$((port+1))
  PORT=$port DATA_DIR="$work/$app" node_modules/.bin/dupe up "$app" --node >"$app.log" 2>&1 &
  curl --fail --silent --show-error --retry 40 --retry-delay 1 --retry-all-errors --max-time 60 "http://127.0.0.1:$port/health" 2>curl.log || { cat curl.log "$app.log"; exit 1; }
  echo
done
echo 'The packaged CLI installs and starts Feedback and Forms.'
