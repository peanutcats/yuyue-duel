'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { bundleClient } = require('./bundle-client');

const webBundle = () => bundleClient('js/web-game.js', { sharedSource: true });
if (require.main === module) {
  const target = path.join(__dirname, '../js/web-game.bundle.js');
  fs.writeFileSync(target, webBundle());
  console.log('网页资源已生成 js/web-game.bundle.js');
}
module.exports = { webBundle };
