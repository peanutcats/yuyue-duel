'use strict';

const { showDialog, action, paragraph } = require('./web-platform');
const sessionKey = 'yuyue.cloud.web-session';
const settingsKey = 'yuyue.settings';

function migrateSettings(platform) {
  const keys = ['target', 'music', 'sound', 'hint', 'skills', 'venue', 'courtMode', 'matchFps', 'shotControl', 'courtCamera'];
  const current = platform.read(settingsKey, null);
  if (current) return;
  const values = keys.map(key => [key, platform.read('yuyue.' + key, undefined)]).filter(([, value]) => value !== undefined);
  if (values.length) platform.write(settingsKey, Object.fromEntries(values));
}

function webAccount(platform, config) {
  const api = config.account.apiUrl;
  async function request(path, method, data, token) {
    if (!api) throw Error('请通过网页服务打开游戏后使用云存档');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(api + path, {
        method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: data === undefined ? undefined : JSON.stringify(data),
        credentials: 'omit', cache: 'no-store', signal: controller.signal,
      });
      let body;
      try { body = await res.json(); } catch (_) { throw Error('云存档服务暂不可用，请稍后再试'); }
      if (!res.ok) throw Object.assign(Error(body.message || '云存档暂不可用'), { status: res.status, code: body.code, current: body.current });
      return body;
    } finally { clearTimeout(timeout); }
  }
  function clearSession(account) {
    account.token = account.expires = null;
    account.rawSet(sessionKey, 'null');
  }
  function prepareAccount(account) {
    if (!account.enabled) return;
    const saved = platform.read(sessionKey, null);
    if (saved?.id === account.user?.id && saved?.token && saved.expires > Date.now()) {
      account.token = saved.token;
      account.expires = saved.expires;
    }
    account.login = async () => {
      if (account.token && account.expires > Date.now()) return account.sync();
      clearSession(account);
      throw Error('请在「个人资料」关联微信账号');
    };
  }

  async function pair(account, panel, isOpen) {
    const status = paragraph('正在获取关联码…');
    panel.body.append(status);
    const link = await request('/api/account/link', 'POST', {}, null);
    if (!isOpen()) return;
    status.textContent = '在微信小游戏打开「个人资料 → 关联网页」，输入下方的关联码。';
    const code = document.createElement('strong');
    code.className = 'cloud-code';
    code.textContent = link.code.slice(0, 4) + ' ' + link.code.slice(4);
    panel.body.append(code, paragraph('关联码三分钟内有效。'));
    while (isOpen() && Date.now() < link.expires) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      if (!isOpen()) return;
      const remote = await request('/api/account/link/poll', 'POST', { code: link.code, secret: link.secret }, null);
      if (!isOpen()) return;
      if (remote.pending) continue;
      account.token = remote.token;
      account.expires = remote.expires;
      await account.reconcile(remote);
      account.rawSet(sessionKey, JSON.stringify({ id: remote.user.id, token: remote.token, expires: remote.expires }));
      if (isOpen()) panel.close();
      platform.toast(account.conflict ? '请选择继续使用的游戏进度' : '微信账号已关联');
      return;
    }
    if (isOpen()) throw Error('关联码已过期，请重新打开关联窗口');
  }

  function openAccount(account) {
    const linked = account.token && account.expires > Date.now();
    if (!linked && account.token) clearSession(account);
    const panel = showDialog(linked ? '微信云存档' : '关联微信');
    let open = true;
    panel.closed.then(() => { open = false; });
    const error = paragraph('');
    error.setAttribute('role', 'status');
    panel.actions.append(action('关闭', () => panel.close()));
    const report = e => {
      if (!open) return;
      error.textContent = e.message || '操作失败，请稍后再试';
      panel.body.append(error);
    };
    if (!linked) {
      pair(account, panel, () => open).catch(report);
      return;
    }

    const status = paragraph(account.message);
    panel.body.append(status);
    let busy = false;
    const run = fn => async () => {
      if (busy) return;
      busy = true;
      error.remove();
      try { await fn(); }
      catch (e) { report(e); }
      finally { busy = false; status.textContent = account.message; }
    };
    panel.actions.append(
      action('历史版本', run(async () => {
        const entries = await account.history();
        if (!open) return;
        panel.body.replaceChildren(status);
        if (!entries.length) panel.body.append(paragraph('还没有历史版本。'));
        for (const entry of entries) {
          const row = document.createElement('div'), text = document.createElement('span');
          row.className = 'cloud-row';
          text.textContent = `版本 ${entry.revision} · ${new Date(entry.updatedAt).toLocaleString('zh-CN')}`;
          let confirming = false;
          const restore = action('恢复', run(async () => {
            if (!confirming) {
              confirming = true;
              restore.textContent = '确认恢复';
              return;
            }
            await account.restore(entry);
            panel.close();
            platform.toast('历史进度已恢复');
          }));
          restore.disabled = account.dirty || !!account.conflict;
          row.append(text, restore);
          panel.body.append(row);
        }
      })),
      action('退出登录', run(async () => {
        await account.logout();
        clearSession(account);
        panel.close();
      })),
      action('立即同步', run(async () => {
        await account.sync();
        if (account.conflict) panel.close();
      }), true),
    );
  }

  return {
    accountOptions: { request },
    prepareAccount, openAccount,
    session: account => account.token || config.account.required ? account.authToken() : Promise.resolve(null),
  };
}

module.exports = { webAccount, migrateSettings };
