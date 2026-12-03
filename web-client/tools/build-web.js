'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { bundleClient } = require('./bundle-client');

function webBundle() {
  // Decode one small contact sample locally while the shot variants download.
  const contact = fs.readFileSync(path.join(__dirname, '../minigame/assets/audio/hit.wav')).toString('base64');
  return bundleClient('js/web-game.js', {
    sharedSource: true,
    before: `run('js/web-audio.js').contactSample = ${JSON.stringify(contact)};`,
  });
}
if (require.main === module) {
  const target = path.join(__dirname, '../js/web-game.bundle.js');
  fs.writeFileSync(target, webBundle());
  console.log('网页资源已生成 js/web-game.bundle.js');
}
module.exports = { webBundle };
