'use strict';
const productionPreview = require('./production-preview');

const development = { env: 'prod-d9g91zv98490ac83f', service: 'yuyue-dev', path: '/ws' };
const production = { env: 'useful-albatross-d6ejnj7ac8f66fb', service: 'yuyue-prod', path: '/ws' };
const rehearsal = { ...production, service: 'yuyue-rehearsal' };

const config = {
  appId: 'wx4c24e883bac82367',
  version: '1.40.1',
  account: { enabled: true },
  resultAdUnitId: 'adunit-a549363decc069c2',
  cupRewardAdUnitId: 'adunit-348e2feb3a0d0513',
  // Cloud SDK transport does not require a manually configured socket domain.
  // Use 'socket' only for explicit public WSS/local testing; 'off' disables online.
  networkTransport: 'cloud',
  cloud: development,
  shareTitle: '羽跃对决｜来一场羽毛球！',
  communityLinks: {
    club: '-SSEykJvFV3pORt5kTNpSyAEvhNOGQj3SuUd_56-SHDNYtp6B_VLWLWw-cE1BZedB66pPCCdXTvF_cPNkwG55cvwrASr6GUqI2r6Hw8H437vpyQ-6sUSMPpk0m7lLbRaIBB5r1qrWr_k8NRUAO2nZ0RXo013G9RY5Ee7X4UR05H3cvPK3GEoCjfjaWgAc4RWESL94C1zfSsoZwAnCNgBdxaW6tx7co0aNS-2cHUfNq01p47jq2RPfeXVuhFzgrQ9qlPYCnwhWi_ONbvZAbrEhvUAtiSzDOmUgLKMFBQ9IXfkkaC5CbsI_mwGBAnxqec34ImCV0qmQGnupnvS25PPNg',
    // 官方「评价与推荐」组件 OPENLINK 常量
    recommend: 'TWFRCqV5WeM2AkMXhKwJ03MhfPOieJfAsvXKUbWvQFQtLyyA5etMPabBehga950uzfZcH3Vi3QeEh41xRGEVFw',
  },
  maxPixelRatio: 3,
  pixelBudget: 3.2e6,
  lowPixelRatio: 2,
  maxLayerPixelRatio: 1.5,
  lowLayerPixelRatio: 1.25,
};

function resolve(wx, preview = productionPreview) {
  if (config.networkTransport !== 'cloud') return config;
  let version;
  try { version = wx.getAccountInfoSync?.()?.miniProgram?.envVersion; } catch (_) {}
  if (version === 'release') return { ...config, cloud: production };
  if (version === 'develop' || version === 'trial') {
    if (preview === 'production') {
      return { ...config, cloud: production, storagePrefix: 'cloudbase-production-check:' };
    }
    if (version === 'trial' && preview === true) return { ...config, cloud: rehearsal, storagePrefix: 'cloudbase-preview:' };
    return { ...config, storagePrefix: 'development:' };
  }
  // An unknown client version must not send a player's writes to the wrong environment.
  return { ...config, networkTransport: 'off', account: { ...config.account, enabled: false } };
}

config.resolve = resolve;
module.exports = config;
