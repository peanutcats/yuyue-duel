'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function guestViewSource() {
  const network = fs.readFileSync(path.join(root, 'js/net.js'), 'utf8');
  const start = network.indexOf('  const stamp =');
  const marker = '  YY.GuestView = GuestView;';
  const end = network.indexOf(marker, start);
  if (start < 0 || end < 0) throw new Error('GuestView source markers changed');
  const view = network.slice(start, end + marker.length).replaceAll('performance.now()', 'YY.platform.now()');
  return `// Generated from js/net.js. Do not edit here.
(function(G) { const YY = G.YY, KIND = ['over', 'side', 'under'];
${view}
})(typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis);
`;
}

function bundleClient(entry, { sharedSource = false, before = '', after = '' } = {}) {
  const modules = new Map();
  function add(id) {
    if (modules.has(id)) return;
    const canonical = sharedSource && id.startsWith('minigame/shared/');
    const file = canonical ? id.replace('minigame/shared/', 'js/') : id;
    const source = canonical && id.endsWith('/net-view.js') ? guestViewSource() : fs.readFileSync(path.join(root, file), 'utf8');
    const dependencies = {};
    modules.set(id, { source, dependencies });
    for (const [, relative] of source.matchAll(/\brequire\(['"](\.[^'"]+)['"]\)/g)) {
      let target = path.posix.normalize(path.posix.join(path.posix.dirname(id), relative));
      if (!target.endsWith('.js')) target += '.js';
      dependencies[relative] = target;
      add(target);
    }
  }
  add(entry);
  const entries = [...modules].map(([id, { source, dependencies }]) =>
    `${JSON.stringify(id)}: [${JSON.stringify(dependencies)}, function(require, module, exports) {\n${source}\n}]`);
  return `// Generated browser bundle.
(function () {
  'use strict';
  const modules = {${entries.join(',\n')}};
  const cache = new Map();
  function run(id) {
    if (cache.has(id)) return cache.get(id).exports;
    const [dependencies, factory] = modules[id];
    const module = { exports: {} };
    cache.set(id, module);
    factory(relative => run(dependencies[relative]), module, module.exports);
    return module.exports;
  }
${before ? '  ' + before + '\n' : ''}  run(${JSON.stringify(entry)});
${after ? '  ' + after + '\n' : ''}})();
`;
}

module.exports = { bundleClient, guestViewSource };
