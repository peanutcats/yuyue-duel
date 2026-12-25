#!/usr/bin/env bash
# Reuse the server allowlist, excluding CloudRun-specific files and all local config.
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node -e 'require("./tools/build-cloudrun").buildCloudrun(process.argv[1])' "$tmp"
unzip -q "$tmp/yuyue-cloudrun.zip" 'server/*.js' 'js/*.js' 'minigame/src/ai-2d.js' \
  package.json package-lock.json manifest.json -d "$tmp/app"
node - "$tmp/app" <<'NODE'
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = process.argv[2];
const manifest = require(path.join(root, 'manifest.json'));
const files = fs.readdirSync(root, { recursive: true }).filter(name =>
  name !== 'manifest.json' && fs.statSync(path.join(root, name)).isFile());
const sha256 = {};
for (const name of files.sort()) {
  const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, name))).digest('hex');
  if (hash !== manifest.sha256[name]) throw Error(name);
  sha256[name] = hash;
}
fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify({ ...manifest, sha256 }, null, 2) + '\n');
NODE
mkdir -p output/selfhost
COPYFILE_DISABLE=1 tar --format=ustar -czf "$tmp/server.tar.gz" -C "$tmp/app" .
mv "$tmp/server.tar.gz" output/selfhost/server.tar.gz
cd output/selfhost
shasum -a 256 server.tar.gz | tee server.tar.gz.sha256
