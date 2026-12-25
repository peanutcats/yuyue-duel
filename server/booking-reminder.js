'use strict';

// The account service is the only process that needs the WeChat AppSecret.
// Template keywords and their numbering depend on the approved template.
function createReminder(accounts, env = process.env) {
  const template = env.WX_BOOKING_TEMPLATE_ID?.trim();
  if (!template || !accounts.secret) return null;
  let fields;
  try { fields = JSON.parse(env.WX_BOOKING_FIELDS || '{"thing1":"title","time2":"time","thing3":"note"}'); }
  catch (_) { fields = null; }
  const state = env.WX_BOOKING_STATE || 'formal';
  if (!['formal', 'trial', 'developer'].includes(state) || !fields || !Object.keys(fields).length ||
      !Object.entries(fields).every(([key, name]) => /^[a-z]+\d+$/.test(key) && ['time','title','note','rules'].includes(name))) {
    accounts.logger?.warn?.('[booking] 请检查微信约球模板字段与版本，已停用微信提醒');
    return null;
  }
  async function post(path, body) {
    const response = await accounts.fetchWechat('https://api.weixin.qq.com/' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000), redirect: 'error',
    });
    if (!response.ok) throw Error('微信服务暂不可用');
    return response.json();
  }
  let cached, refreshing;
  function accessToken(force = false) {
    if (!force && cached?.until > Date.now()) return cached.token;
    return refreshing ||= post('cgi-bin/stable_token', {
      grant_type: 'client_credential', appid: accounts.appId, secret: accounts.secret, force_refresh: force,
    }).then(result => {
      if (!result.access_token) throw Error('微信推送凭证暂不可用');
      cached = { token: result.access_token, until: Date.now() + (result.expires_in - 120) * 1000 };
      return cached.token;
    }).finally(() => { refreshing = null; });
  }
  return {
    template,
    async send(booking, player, receipt={}) {
      const values = {
        title: '羽跃对决在线约球', note: '比赛即将开始，请到我的约球查看',
        time: new Date(booking.at + 8 * 3600000).toISOString().slice(0,16).replace('T', ' '),
        rules: booking.courtMode.toUpperCase() + ' · ' + booking.target + ' 分制',
      };
      const body = {
        touser: player.openid, template_id: template, miniprogram_state: state,
        page: 'index?booking=' + booking.id,
        data: Object.fromEntries(Object.entries(fields).map(([key, name]) => [key, { value: values[name] }])),
      };
      let refresh=false,refreshed=false;
      for (let attempt = 0; attempt < 3; attempt++) {
        const token = await accessToken(refresh);
        refresh=false;
        const result = await post('cgi-bin/message/subscribe/send?access_token=' + encodeURIComponent(token), body);
        const code=Number(result.errcode);
        if (code === 0 && result.errcode!=null) return true;
        // Retry only an explicit rejection. A timeout can mean it was sent.
        if([40001,40014,42001].includes(code)&&!refreshed){refresh=refreshed=true;continue;}
        if(code===41030&&body.page){delete body.page;continue;}
        if(Number.isInteger(code))receipt.code=code;
        accounts.logger?.warn?.('[booking] 微信未接受订阅提醒',code);
        return false;
      }
      return false;
    },
  };
}
module.exports = { createReminder };
