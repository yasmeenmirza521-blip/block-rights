#!/bin/sh
# Bundles React + app into one self-contained HTML file (no CDN needed).
set -e
cd "$(dirname "$0")"
NODE_PATH=${NODE_PATH:-/opt/npm-tools/node_modules} /opt/npm-tools/node_modules/.bin/esbuild app.jsx --bundle --minify --format=iife --jsx=automatic --define:process.env.NODE_ENV='"production"' --outfile=bundle.js
python3 - <<'PY'
css = open("style.css").read(); js = open("bundle.js").read().replace("</script", "<\\/script")
html = f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Block Rights dApp</title><style>{css}</style></head><body><div id="root"></div><script>{js}</script></body></html>'
open("block-rights-dapp.html", "w").write(html)
PY
echo "built block-rights-dapp.html"
