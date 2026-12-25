'use strict';
const defaults = require('./config');
const config = defaults.resolve(wx);
const createPlatform = require('./src/platform');
const startGame = require('./src/start');
const host = typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis;
// The first canvas is the sole visible canvas; subsequent canvases cache art.
const canvas = wx.createCanvas();
const platform = createPlatform(wx, config);
// Exposed for WeChat Developer Tools debugging, never used for server authority.
host.YuyueGame = startGame(platform, canvas, config);
host.YuyueGame.init();
// Recompiling in Developer Tools leaves stale native views from the ad SDK.
if (host.YuyueGame.nativeViewport.host !== 'devtools') {
  platform.resultAd = require('./src/result-ad')(platform, config.resultAdUnitId);
  // Creating the SDK singleton immediately pulls a video. Defer it until
  // entering an eligible tournament fixture or revisiting a saved loss.
  platform.prepareCupRewardAd = () => {
    platform.cupRewardAd ||= require('./src/cup-reward-ad')(platform, config.cupRewardAdUnitId);
  };
  platform.resultNativeAd = require('./src/result-native-ad')(platform, config.resultNativeAdUnitId);
}
