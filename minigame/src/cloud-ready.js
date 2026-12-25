'use strict';

// HTTP and match sockets share one SDK initialization for this game instance.
const sessions = new WeakMap();
module.exports = function cloudReady(platform, env) {
  const cloud = platform.wx.cloud;
  const current = sessions.get(platform);
  if (current?.env === env && current?.cloud === cloud) return current.ready;
  const entry = { cloud, env };
  entry.ready = Promise.resolve(cloud.init({ env, traceUser: false })).catch(error => {
    if (sessions.get(platform) === entry) sessions.delete(platform);
    throw error;
  });
  sessions.set(platform, entry);
  return entry.ready;
};
