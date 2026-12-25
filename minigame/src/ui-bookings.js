'use strict';

const { clock, date, label, rules } = require('./bookings');
const MIN = 60000, DAY = 1440 * MIN;

module.exports = function install(UI, C, PAD) {
  const P = UI.prototype;
  P.bookings = function () {
    const a = this.app, m = a.bookings, now = m.now(), mine = m.tab === 'mine';
    const top = Math.max(58, this.capB + 5), h = this.H - top - 16;
    const left = Math.min(270, Math.round((this.W - 2 * PAD) * .30)), x = PAD + left + 14, w = this.W - x - PAD;
    const next = m.current(), busy = m.saving || m.subscribing;
    this.header('在线约球', '北京时间 · 友谊赛不计排名', () => a.show('friend'), 'back', 100);
    this.button('booking-refresh', m.loading ? '同步中' : '刷新', this.capL - 94, 10, 90, 36, () => m.refresh(true),
      { size: 13, icon:'retry', disabled: m.loading || busy });
    this.kineticBlade(PAD,top,left,h,{ slantL: 5, accent:C.gold, top:'#27445c',bot:'#0d1b2c' });
    const hero = Math.min(h * .46, 190), g = this.g;
    g.save();
    this.bladePath(PAD+2,top+2,left-4,hero,4,0);
    g.clip();
    this.venuePreview('arena', PAD+2, top+2, left-4, hero, 0);
    g.fillStyle = this.grad(0,top,0,top+hero,[[0,'rgba(9,22,38,.32)'],[.6,'rgba(8,20,34,.68)'],[1,'#142539']]);
    g.fillRect(PAD, top, left, hero);
    this.shuttle(PAD + left - 38, top + 36, 24);
    g.restore();
    this.chip(next?.code ? '可以进房' : next ? '下一场' : '自由约战', PAD+15,top+23,C.goldHi,{ size:11,h:21,icon:'clock' });
    this.text(next ? (next.code ? '房间 ' + next.code : label(next,now)) : '约个时间', PAD+15, top+hero-46, 23, C.text, 900,'left',left-28);
    const who = next ? (next.opponent ? '对手 · ' + next.opponent : '等待球友应战') : '找球友打一场';
    this.text(who, PAD+16,top+hero-18,13,C.cyan,700,'left',left-32);
    const by = this.H - 75, hintY = top + hero + 17;
    const hint = this.P.web
      ? '开赛前 5 分钟将在页面内提醒，开赛后 15 分钟内可进房。'
      : m.template && a.P.wx.requestSubscribeMessage
      ? '可在「我的约球」订阅开赛前 5 分钟的微信提醒。开赛后 15 分钟内可进房。'
      : !m.loaded?'正在同步约球和微信提醒状态。':!m.template?'微信提醒暂未配置，开赛前 5 分钟会在游戏内提醒。':'当前环境不支持微信提醒，请用微信打开小游戏订阅。';
    this.fitWrap(hint, PAD+16, hintY, left-32, by-hintY-6, C.sub, { size:12.5, min:11, lead:1.48 });
    this.button('booking-create','发布约球',PAD+13,by,left-26,44,() => m.create(),
      { primary:true, icon:'racket', size:16, disabled:busy || !m.loaded || !a.account.token });
    this.seg('booking-tab',x,top,w,40,[['open','约球大厅  ' + m.open.length],['mine','我的约球  ' + m.mine.filter(b => b.status !== 'cancelled').length]],
      m.tab,v => { m.tab = v; },{ size:14 });
    const y = top + 49, list = mine ? m.mine : m.open, height = this.H - y - 39;
    if (list.length) {
      const stride = 81;
      this.scrollArea('booking-' + m.tab,x,y,w-5,height,stride*list.length-6,sy => {
        for (let i = Math.max(0,Math.floor((y-sy)/stride)); i < list.length && sy+i*stride < y+height; i++)
          this.bookingRow(list[i], x, sy + i*stride, w-5, mine, now, busy);
      },{bleed:2});
    } else {
      const mid = y + height / 2;
      this.rect(x,y,w,height,'rgba(9,22,36,.6)',8,this.alpha(C.cyan,.18));
      this.circle(x+w/2,mid-33,22,this.alpha(C.cyan,.10),this.alpha(C.cyan,.32));
      this.icon(m.error ? 'retry' : 'users',x+w/2,mid-33,22,C.cyan);
      const title = m.error || (!m.loaded && m.loading ? '正在加载约球…' : mine ? '还没有约球' : '暂时没有待应战的约球');
      this.text(title,x+w/2,mid+9,16,C.text,800,'center',w-24);
      this.text(m.error ? '点击右上角刷新重试' : mine ? '去大厅应战，或自己发布一场' : '发布一场约球，等球友来应战',
        x+w/2,mid+35,12,C.sub,600,'center',w-24);
    }
    const foot = m.error || (mine ? '约球开始前可以取消，取消后会通知对方' : '按开赛时间排序 · 点右上角刷新查看新邀约');
    this.text(foot,x+4,this.H-21,11,m.error ? C.orange : C.dim,600,'left',w-8);
  };
  P.bookingRow = function (b, x, y, w, mine, now, busy) {
    const m = this.app.bookings, cancelled = b.status === 'cancelled', valid = now < b.at;
    const col = cancelled ? C.dim : b.code ? C.green : mine ? C.gold : C.cyan;
    this.rect(x,y,w,75,'#122638',7,this.alpha(col,.29));
    this.rect(x,y+6,3,63,col,1.5);
    this.text(date(b.at,now),x+46,y+21,12,C.sub,650,'center');
    this.text(clock(b.at),x+46,y+48,21,col,850,'center');
    this.rect(x+90,y+12,1,51,C.line);
    const canSub = mine && m.canSubscribe(b), tx = x + 103, tw = w - 212;
    const name = mine ? b.opponent ? '对手 · ' + b.opponent : '等待应战' : b.host;
    this.text(name,tx,y+(mine?16:24),14.5,C.text,800,'left',tw);
    this.text(rules(b),tx,y+(mine?36:51),12,C.sub,600,'left',tw);
    if (mine) {
      const push = b.push === 'failed' ? (b.pushCode===43101?'需重新授权':'提醒失败'+(b.pushCode?' '+b.pushCode:'')) : b.push==='sending'?'微信发送中':b.push === 'sent' ? '微信已受理'
        : b.push ? '已订阅微信提醒' : '游戏内提醒';
      const status = cancelled ? (b.byMe ? '已取消' : '对方已取消') : b.code ? '房间码  ' + b.code
        : !valid ? '正在安排房间…' : (b.opponent ? '已约好' : '已发布') + ' · ' + push;
      this.text(status,tx,y+57,b.code ? 15 : 11.5,col,750,'left',tw);
    }
    const bx = x+w-100;
    if (!mine) this.button('accept-' + b.id,'应战',bx,y+17,88,41,() => this.openDialog({
      title:'确认应战？', body:b.host + ' 约你在' + label(b,now) + ' 对战。' + rules(b) + '，双方准备后开赛。',
      icon:'racket',action:'确认应战',bodyHeight:61,submit:() => m.refresh(true,{action:'accept',id:b.id}),
    }),{ primary:true, disabled:busy || !valid, size:15 });
    else if (b.code) this.button('enter-' + b.id,'进入房间',bx,y+17,88,41,() => m.join(b),{primary:true, size:14, disabled:busy});
    else if (!cancelled && valid) {
      if (canSub) this.button('subscribe-' + b.id,b.push==='failed'?'重新订阅':'微信提醒',bx,y+5,88,31,() => m.subscribe(b),{ selected:true,size:12.5,disabled:busy });
      this.button('cancel-' + b.id,'取消约球',bx,y+(canSub?39:19),88,canSub?31:37,() => this.openDialog({
        title:'取消这场约球？',body:label(b,now) + (b.opponent ? ' 的约球将取消，我们会在游戏内通知对方。' : ' 的约球将从大厅撤下。'),
        icon:'clock', action:'确认取消',cancel:'保留约球',danger:true,submit:() => m.refresh(true,{action:'cancel',id:b.id}),
      }),{ size:12.5,disabled:busy,color:C.sub });
    }
  };
  P.bookingCreate = function () {
    const a = this.app, m = a.bookings, d = m.draft, now = m.now(), min = now+10*MIN, max = now+7*DAY;
    const top = Math.max(60,this.capB+6), h = this.H-top-78, gap = 14, w = (this.W-2*PAD-gap)/2, rx = PAD+w+gap;
    this.header('发布约球','北京时间 · 提前 10 分钟至 7 天',() => a.show('bookings'));
    for (const [x,title,col] of [[PAD,'开赛时间',C.cyan],[rx,'对战规则',C.gold]]) {
      this.kineticBlade(x,top,w,h,{slantL:4,accent:col,top:'#233e55',bot:'#0c1b2e'});
      this.icon(x===PAD?'clock':'racket',x+23,top+25,17,col);
      this.text(title,x+40,top+25,16,C.text,850);
    }
    const rw = w-30, row = (h-58)/3;
    const change = delta => {
      d.at = Math.max(Math.ceil(min/MIN)*MIN, Math.min(Math.floor(max/MIN)*MIN,d.at+delta));
    };
    const y = top+46, step = (rw+6)/3;
    for (const [i,id,value,delta] of [[0,'day',date(d.at,now),DAY],[1,'hour',clock(d.at).slice(0,2),60*MIN],[2,'minute',clock(d.at).slice(3),5*MIN]]) {
      const x = PAD+15+i*step, width = step-6;
      this.button('booking-'+id+'-up','＋',x,y,width,32,()=>change(delta),{size:18,disabled:d.at+MIN>max || (id==='day' && date(d.at,now)===date(max,now))});
      this.text(value,x+width/2,y+row-2,i?26:19,C.cyan,850,'center',width);
      this.button('booking-'+id+'-down','−',x,y+row*2-36,width,32,()=>change(-delta),{size:20,disabled:d.at-MIN<min || (id==='day' && date(d.at,now)===date(min,now))});
    }
    this.text(':',PAD+15+2*step-3,y+row-3,23,C.cyan,800,'center');
    for (const [i,delay] of [15,30,60].entries()) {
      this.button('booking-delay-'+delay,delay===60?'1 小时后':delay+' 分钟后',PAD+15+i*step,y+2*row+6,step-6,row-8,
        () => { d.at = Math.ceil((m.now()+delay*MIN)/MIN)*MIN; },{size:12});
    }
    for (const [i,key,title,options] of [
      [0,'courtMode','模式',[['2d','横版对战']]],
      [1,'target','分制',[[7,'7 分'],[15,'15 分'],[21,'21 分']]],
      [2,'skills','技能',[[true,'开启'],[false,'关闭']]],
    ]) {
      const cy = top+48+row*i+row/2;
      this.text(title,rx+17,cy,13,C.sub,700);
      if(!i){this.text('横版对战',rx+63,cy,13,C.text,750);continue;}
      this.seg('booking-'+key,rx+59,cy-20,w-74,40,options,d[key],v=>{d[key]=v;},{size:13});
    }
    this.text((d.at<min ? '开赛时间太近，请重新选择' : label(d,now)+'  ·  '+rules(d)),PAD+4,this.H-50,15,C.goldHi,800,'left',this.W-2*PAD-205);
    this.text('同一账号最多约 5 场，两场至少间隔 15 分钟',PAD+4,this.H-26,11.5,C.sub,600);
    this.button('booking-publish',m.saving?'发布中…':'确认发布',this.W-PAD-184,this.H-62,184,46,
      () => m.refresh(true,{ action:'publish', ...d }),{ primary:true,icon:'check',disabled:m.saving || d.at<min || d.at>max });
  };
};
