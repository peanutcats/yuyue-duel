'use strict';

// Direct access is a build-time choice. No URL can be injected by launch options
// or a remote announcement, and a failed request never changes its destination.
module.exports = function directOptions(args) {
  const flags = args.filter(x => x.startsWith('--direct-'));
  if (!flags.length) return null;
  if (flags.some(x => !/^--direct-(?:api=.+|ws=.+|release)$/.test(x)) ||
      new Set(flags.map(x => x.split('=')[0])).size !== flags.length)
    throw Error('请用 --direct-api=https://域名 --direct-ws=wss://域名/ws，参数不可重复');
  const release = flags.includes('--direct-release');
  if (args.includes('--rehearse-migration') || args.includes('--split-match') ||
      (args.includes('--verify-production') && !release) || (release && args.includes('--use-test-server')))
    throw Error('直连配置与当前环境选择冲突，请明确区分开发和正式入口');
  function endpoint(key, scheme, path) {
    const prefix = '--direct-' + key + '=';
    const raw = flags.find(x => x.startsWith(prefix))?.slice(prefix.length);
    let url;
    try { url = new URL(raw); } catch (_) {}
    if (!url || url.protocol !== scheme + ':' || url.pathname !== path ||
        url.username || url.password || url.search || url.hash || url.port ||
        !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname) ||
        ![url.href, path === '/' ? url.origin : url.href].includes(raw)) {
      throw Error(prefix + scheme + '://域名' + path + ' 须为固定的 HTTPS 或 WSS 地址，不得含凭据或查询参数');
    }
    return path === '/' ? url.origin : url.href;
  }
  return { release, apiUrl:endpoint('api','https','/'), serverUrl:endpoint('ws','wss','/ws') };
};
