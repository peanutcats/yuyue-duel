'use strict';

const clip = (s, length) => typeof s === 'string' ? s.trim().slice(0, length) : '';

function normalize(payload) {
  const notices = [];
  if (Array.isArray(payload?.notices)) {
    for (const item of payload.notices.slice(0, 12)) {
      const title = clip(item?.title, 48), body = clip(item?.body, 500);
      const bullets = Array.isArray(item?.bullets) ? item.bullets.slice(0, 8).map(b => clip(b, 160)).filter(Boolean) : [];
      if (title && (body || bullets.length))
        notices.push({title, badge:clip(item.badge, 8) || '公告', ...(bullets.length ? {bullets} : {body})});
    }
  }
  const data = payload?.invite, validBefore = clip(data?.validBefore, 16);
  const date = new Date(validBefore + 'T00:00:00Z');
  const image = clip(data?.image, 2048);
  const invite = /^https:\/\/[^/\s]+\/\S+$/.test(image) && Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === validBefore
    ? {image, validBefore, name:clip(data.name, 16) || '羽跃交流群'} : null;
  return {notices, invite};
}

// The packaged bulletin stays usable offline. The QR image and its expiry
// always travel together, so a new date cannot extend an old code.
const FRESH = 30 * 60000, MAX_AGE = 24 * 3600000;
async function refresh(app, localOnly = false) {
  const {account, P} = app;
  const cfg = account.config, now = Date.now();
  if (P.web && (!account.enabled || !cfg.account?.apiUrl)) return;
  const key = 'yuyue.bulletin.' + cfg.version + '.' + (cfg.account?.apiUrl || cfg.cloud?.service);
  const saved = P.read(key, null);
  const age = now - saved?.at;
  app.remoteAnnouncement = age >= 0 && age < MAX_AGE ? normalize(saved.data) : null;
  if (localOnly || (age >= 0 && age < FRESH) || app.bulletinLoading || now < (app.nextBulletin || 0)) return;
  if (!P.web && (cfg.networkTransport === 'cloud' ? !P.wx.cloud?.callContainer :
      cfg.networkTransport !== 'socket' || !P.wx.request)) return;
  app.bulletinLoading = true;
  app.nextBulletin = now + 30000;
  try {
    const response = await account.request('/api/announcement', 'GET', undefined, null);
    if (!response?.ok) return;
    app.remoteAnnouncement = normalize(response);
    P.write(key, {at: Date.now(), data: app.remoteAnnouncement});
    app.nextBulletin = Date.now() + FRESH;
    app.requestDraw();
  } catch (err) {
    app.nextBulletin = Date.now() + (err?.status === 404 ? FRESH : 30000);
  } finally { app.bulletinLoading = false; }
}
module.exports = {refresh, normalize};
