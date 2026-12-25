'use strict';
const MIN = 60000, DAY = 1440 * MIN;
const endpoint = '/api/account/bookings';
const shanghai = at => new Date(at + 8 * 3600000).toISOString();
const clock = at => shanghai(at).slice(11,16);
const date = (at, now) => {
  const day = shanghai(at).slice(0,10);
  if (day === shanghai(now).slice(0,10)) return '今天';
  if (day === shanghai(now + DAY).slice(0,10)) return '明天';
  return day.slice(5).replace('-', '/');
};
const rules = b => b.courtMode.toUpperCase() + ' · ' + b.target + ' 分 · ' + (b.skills ? '技能开启' : '无技能');
const active = b => b.status !== 'cancelled';
const label = (b, now) => date(b.at, now) + ' ' + clock(b.at);

class Bookings {
  constructor(app) {
    this.app = app;
    this.tab = 'open';
    this.offset = 0;
    this.reset();
  }
  reset() {
    this.serial = (this.serial || 0) + 1;
    this.owner = null;
    this.mine = [];
    this.open = [];
    this.error = this.template = '';
    this.next = 0;
    this.checkedToken = null;
    this.failures = 0;
    this.followUntil = 0;
    this.seen = this.notified = null;
    this.loading = this.saving = this.loaded = this.subscribing = false;
  }
  now() { return Date.now() + this.offset; }
  hasReminder() {
    const {account, P} = this.app;
    const id = account.cachedUser?.id;
    return !!id && ((this.owner === id && this.now() < this.followUntil) ||
      Number(P.getStorage('yuyue.booking.until.' + id)) > Date.now());
  }
  wake() {
    // An outstanding read may predate time in the background. Never discard a write.
    if (this.loading && !this.saving) { this.serial++; this.loading = false; }
    this.checkedToken = null;
    this.next = this.failures = 0;
  }
  current() {
    const now = this.now();
    return this.mine.find(b => active(b) && now < b.at + (b.opponent ? 15 * MIN : 0));
  }
  enter(tab = 'open') {
    this.tab = tab;
    this.app.show('bookings');
    this.refresh(true);
  }
  create(delay = 30) {
    const { settings } = this.app;
    this.draft = { at: Math.ceil((this.now() + delay * MIN) / (5 * MIN)) * 5 * MIN,
      courtMode: settings.courtMode, target: settings.target, skills: settings.skills !== false };
    this.app.show('bookingCreate');
  }
  join(b) {
    if (this.now() >= b.at + 15 * MIN) return this.refresh(true);
    this.tab = 'mine';
    this.app.joinOnline(b.code, b.id);
  }
  canSubscribe(b) {
    return !!(this.template && this.app.P.wx.requestSubscribeMessage && (!b.push || b.push==='failed') && active(b) && this.now() < b.at);
  }
  subscribe(b) {
    if (!this.canSubscribe(b) || this.saving || this.subscribing) return;
    const a = this.app, template = this.template, owner = this.owner;
    this.subscribing = true;
    let finished=false;
    const done = (accepted,code) => {
      if(finished)return;
      finished=true;
      this.subscribing = false;
      if (!a.running || !owner || owner !== a.account.user?.id) return;
      if (!accepted) {
        if((code===20004 || code==='ban' || code==='reject')&&a.P.wx.openSetting&&!a.ui.activeDialog&&!a.P.hidden()){
          return a.ui.openDialog({title:'微信提醒未开启',body:'仍会在游戏内提醒。可在微信设置里允许订阅消息，再回「我的约球」点微信提醒。',bodyHeight:58,
            cancel:'仅游戏内提醒',action:'查看设置',submit:()=>a.P.wx.openSetting({withSubscriptions:true,fail:()=>a.P.toast('请从右上角菜单进入设置')})});
        }
        return a.P.toast('未开启微信通知，仍会在游戏内提醒'+(Number.isInteger(code)?'（'+code+'）':''));
      }
      this.refresh(true, { action: 'subscribe', id: b.id, template });
    };
    // Must be called directly from touchEnd, never from a network callback.
    try {
      a.P.wx.requestSubscribeMessage({ tmplIds: [template],
        success: result => done(result?.[template] === 'accept',result?.[template]), fail: e => done(false,e?.errCode) });
    } catch (_) { done(false); }
  }
  async refresh(explicit = false, change = null) {
    const a = this.app, ac = a.account;
    if (this.saving || (!explicit && this.loading)) return;
    const serial = ++this.serial, full = explicit || !!change || a.screen === 'bookings';
    this.saving = !!change;
    this.loading = true;
    try {
      if (!ac.enabled) throw Error('请在微信小游戏中登录后约球');
      if (ac.conflict || ac.pending) throw Error('请先返回主页处理云存档');
      if (ac.logging) await ac.logging;
      if (!ac.token || (ac.expires && ac.expires <= Date.now())) {
        if (!explicit || a.inGame()) return;
        if (a.P.web) throw Error('请先在个人资料关联微信');
        await ac.authToken();
      }
      if (!ac.token || ac.pending || ac.conflict || !ac.user?.id || serial !== this.serial) return;
      const user = ac.user.id, token = ac.token;
      if (this.owner && this.owner !== user) return;
      this.owner = user;
      this.checkedToken = token;
      const data = await ac.request(full ? endpoint : endpoint + '/mine', change ? 'POST' : 'GET', change || undefined, token);
      if (serial !== this.serial || !a.running || ac.user?.id !== user || ac.token !== token) return;
      if (!Array.isArray(data?.mine) || !Number.isFinite(data.now)) throw Error('请稍后刷新约球列表');
      this.offset = data.now - Date.now();
      this.template = data.template || '';
      this.mine = data.mine;
      this.failures = 0;
      // An open challenge might be accepted just before its scheduled start.
      // Do one final read at that boundary, even if the local row has expired.
      this.followUntil = Math.max(0, ...this.mine.filter(active).map(b => b.at + 15 * MIN));
      // A deadline is enough to decide whether a cold launch needs a fresh check.
      // Never restore a room code, opponent or session from the hint.
      if (!a.P.web && a.P.getStorage && a.P.setStorage) {
        const key = 'yuyue.booking.until.' + user;
        const until = this.followUntil ? String(this.followUntil - this.offset) : '';
        if ((a.P.getStorage(key) || '') !== until) a.P.setStorage(key, until);
      }
      if (full) { this.open = data.open || []; this.loaded = true; }
      this.error = '';
      if (change) {
        const item = this.mine.find(b => b.id === data.changed);
        if (['bookings','bookingCreate'].includes(a.screen)) {
          this.tab = 'mine';
          if (a.screen !== 'bookings') a.show('bookings');
          a.ui.scroll['booking-mine'] = 0;
        }
        if (change.action === 'publish') {
          if (item && this.canSubscribe(item) && a.screen === 'bookings' && !a.ui.activeDialog && !a.P.hidden()) {
            a.ui.openDialog({ booking: item.id, event: 'open', title: '约球已发布', body: '球友应战后，是否在开赛前 5 分钟接收一次微信提醒？',
              icon: 'clock', action: '订阅微信提醒', cancel: '仅游戏内提醒', submit: () => this.subscribe(item) });
          } else a.P.toast('约球已发布，等待球友应战');
        }
        if (change.action === 'cancel') a.P.toast('约球已取消');
        if (change.action === 'subscribe'){
          const report={pending:'已订阅本场开赛前提醒',sending:'已授权，微信提醒正在发送',sent:'微信已接受本场提醒',failed:'微信提醒发送失败，请重新订阅'};
          a.P.toast(report[item?.push]||'订阅未确认，请刷新我的约球');
        }
      }
      this.alert();
    } catch (err) {
      if (serial !== this.serial || !a.running) return;
      if (err.status === 401) ac.failed(err);
      this.failures++;
      if (err.status === 404) this.failures = 3;
      this.error = err.status === 404 ? '约球服务尚未开放' : err.message || '网络未连接，请重试';
      if (explicit && ['bookings','bookingCreate'].includes(a.screen)) {
        if (ac.conflict) a.ui.openProgressChoice(() => this.refresh(true));
        else a.P.toast(this.error);
      }
    } finally {
      if (serial === this.serial) {
        this.loading = this.saving = false;
        const first = this.current(), now = this.now();
        const until = Math.min(...this.mine.filter(b => active(b) && b.at > now).map(b => b.at - now));
        const ms = this.error ? (change ? 1500 : Math.min(60000, 15000 * 2 ** Math.min(2, this.failures - 1)))
          : first?.status === 'starting' ? 2000
          : this.mine.some(b => b.status === 'open') ? 6000
          : a.screen === 'bookings' ? 15000 : 30000;
        this.next = Date.now() + (until > 0 ? Math.min(ms, until + 100) : ms);
        a.requestDraw();
      }
    }
  }
  alert() {
    const a = this.app, u = a.ui;
    const now = this.now(), key = 'yuyue.bookings.seen.' + this.owner;
    const eventFor = b => b.status === 'paired' && b.at - now <= 5 * MIN ? 'soon' : b.status;
    const dialog = u.activeDialog;
    if (dialog?.booking) {
      const current = this.mine.find(b => b.id === dialog.booking);
      if (!current || eventFor(current) !== dialog.event) u.closeDialog();
    }
    if (a.guideState?.required || a.P.hidden() || !this.owner || this.owner !== a.account.user?.id || !a.account.token ||
        a.guideCue || u.activeDialog || u.picker || u.info || u.characterPicker || u.isPortrait) return;
    for (const b of this.mine) {
      if (b.status === 'open' || b.status === 'starting' || b.byMe || now >= b.at + 15 * MIN && active(b)) continue;
      const event = eventFor(b);
      if (event === 'soon' && now >= b.at) continue;
      const seen = this.seen || (this.seen = a.P.read(key, []));
      const mark = b.id + '-' + event;
      if (seen.includes(mark)) continue;
      const text = label(b, now) + ' · ' + b.opponent;
      const title = { cancelled: '对方已取消约球', paired: '约球成功', soon: '约球即将开始', ready: '约球房间已开放' }[event];
      if (a.net.code === b.code && b.code) { seen.push(mark); continue; }
      if (!['menu','friend','bookings','battle','matchmaking','announcement'].includes(a.screen)) {
        if (!['soon','ready'].includes(event) || this.notified === mark) continue;
        this.notified = mark;
        a.P.toast(title + ' · ' + text);
        return;
      }
      if (a.screen === 'announcement' && !['soon','ready'].includes(event)) continue;
      seen.push(mark);
      a.P.write(key, seen.slice(-50));
      if (a.settings.haptics) a.P.vibrate();
      const subscribe = (event === 'paired'||event === 'soon') && this.canSubscribe(b);
      const detail = event === 'ready' ? '房间码 ' + b.code + '，请在开赛后 15 分钟内进入。'
        : event === 'soon' ? '距开赛还有 ' + Math.max(1,Math.ceil((b.at-now)/MIN)) + (subscribe?' 分钟，现在订阅会立即发送微信提醒。':' 分钟，到点即可进房。')
        : event === 'cancelled' ? '本次约球已取消，可以重新约球。'
        : rules(b) + (subscribe ? '。可订阅开赛前 5 分钟的微信提醒。' : '。开赛前 5 分钟会提醒你。');
      u.openDialog({ booking: b.id, event, icon: 'clock', title, body: text + '。' + detail, bodyHeight: 61,
        action: b.code ? '进入房间' : subscribe ? '订阅微信提醒' : '查看约球', cancel: subscribe ? '仅游戏内提醒' : '稍后',
        submit: () => b.code ? this.join(b) : subscribe ? this.subscribe(b) : this.enter('mine') });
      return;
    }
  }
  tick() {
    const a = this.app, ac = a.account;
    if (this.owner && (!ac.token || ac.user?.id !== this.owner)) {
      if (a.ui.activeDialog?.booking) a.ui.closeDialog();
      this.reset();
    }
    if (a.P.hidden() || !ac.token || ac.logging || !ac.user || ac.conflict || ac.pending || !a.net.configured()) return;
    const now = Date.now();
    const newSession = this.checkedToken !== ac.token;
    const follow = this.next === 0 || this.now() < this.followUntil ||
      (this.failures > 0 && this.failures < 3);
    if (!this.loading && (!ac.expires || ac.expires > now) && (newSession || (follow && now >= this.next))) this.refresh();
    if (!this.loading && this.mine.length) this.alert();
  }
}
module.exports = { Bookings, clock, date, rules, label };
