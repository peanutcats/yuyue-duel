'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { bundleClient } = require('./bundle-client');

function webBundle({ minify = false } = {}) {
  // Decode one small contact sample locally while the shot variants download.
  const contact = fs.readFileSync(path.join(__dirname, '../minigame/assets/audio/hit.wav')).toString('base64');
  const raw = bundleClient('js/web-game.js', {
    sharedSource: true,
    before: `run('js/web-audio.js').contactSample = ${JSON.stringify(contact)};`,
  });
  if (!minify) return raw;
  const { minify_sync } = require('terser');
  const result = minify_sync({ 'web-game.bundle.js': raw }, {
    compress: { passes: 2, keep_infinity: true },
    mangle: { properties: false },
    keep_classnames: true,
    format: { max_line_len: false },
  });
  if (!result?.code) throw new Error('网页包压缩失败');
  return '// Generated browser bundle.\n' + result.code + '\n';
}

if (require.main === module) {
  const noMinify = process.argv.includes('--no-minify');
  try {
    require('./build-web-art').buildWebArt();
  } catch (err) {
    console.warn('[build-web] 跳过 WebP 生成：', err?.message || err);
  }
  const code = webBundle({ minify: !noMinify });
  const target = path.join(__dirname, '../js/web-game.bundle.js');
  fs.writeFileSync(target, code);
  console.log(`网页资源已生成 js/web-game.bundle.js（${(Buffer.byteLength(code) / 1024).toFixed(0)} KiB${noMinify ? '，未压缩' : '，已压缩'}）`);
}

module.exports = { webBundle };
