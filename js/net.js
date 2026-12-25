/* 羽跃对决 · 在线对战（WebRTC / PeerJS）
 * 房主权威：房主运行完整模拟，好友只上传输入、接收状态快照并插值渲染。
 * 如需自建信令服务器，修改 YY.NET_CONFIG.peer（参见 PeerJS 文档）。
 */
(function (G) {
  'use strict';
  const YY = G.YY;
  YY.NET_CONFIG = {
    prefix: 'yuyue-duel-',
    cdn: [
      'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
      'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    ],
    // 自建信令示例：{ host: 'your.server', port: 9000, path: '/peer', secure: true }
    peer: { debug: 1 },
    // STUN：探测公网地址，用于直连
    stun: [
      { urls: ['stun:stun.miwifi.com:3478', 'stun:stun.chat.bilibili.com:3478'] },
      { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
    ],
    // TURN：直连失败时中转。由本站 /api/turn（Vercel 函数 + Cloudflare）下发临时凭证
    turnEndpoint: 'api/turn',
    // 开发调试：URL 加 ?loopback=1 时，用 BroadcastChannel 在同一浏览器的两个标签页之间联机
    loopback: /[?&]loopback=1/.test(location.search),
  };

  /** 同浏览器多标签页的回环连接（仅用于调试联机逻辑） */
  function loopConn(code, role, onReady) {
    const bc = new BroadcastChannel('yuyue-loop-' + code);
    const h = {};let closed=false;
    const conn = {
      open: false,
      on(ev, f) { h[ev] = f; },
      send(d) { bc.postMessage({ from: role, d }); },
      close() { if(closed)return;closed=true;const wasOpen=conn.open;conn.open=false;if(wasOpen)bc.postMessage({from:role,bye:1});bc.close();if(wasOpen&&h.close)h.close(); },
    };
    bc.onmessage = (e) => {
      if(closed)return;
      const m = e.data;
      if (m.from === role) return;
      if (m.hello) {
        if (!conn.open) { conn.open = true; if (role === 'host') bc.postMessage({ from: role, hello: 1 }); onReady(conn); if (h.open) h.open(); }
        return;
      }
      if (m.bye) { closed=true;conn.open = false; bc.close(); if (h.close) h.close(); return; }
      if (h.data) h.data(m.d);
    };
    if (role === 'guest') bc.postMessage({ from: role, hello: 1 });
    return conn;
  }
  const CODE_CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const genCode = () => Array.from({ length: 4 }, () => CODE_CH[Math.floor(Math.random() * CODE_CH.length)]).join('');

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = res; s.onerror = () => { s.remove(); rej(new Error('load ' + src)); };
      document.head.appendChild(s);
    });
  }

  const cancelled=()=>Object.assign(new Error('连接已取消'),{cancelled:true});
  const Net = (YY.Net = {
    attempt:0,cancelConnect:null,
    checkAttempt(n){if(n!==this.attempt)throw cancelled();},
    peer: null, conn: null, role: null, code: null, rtt: 0.1,
    onMsg: null, onOpen: null, onClose: null, onStatus: null,
    ice: null, iceExp: 0, turn: 'unknown', route: null,
    pending: {}, flushTimer: null, queuedBytes: 0, iceRtt: null, protocol: null,
    /** 获取 ICE 服务器：优先向本站申请 TURN 临时凭证，失败则只用 STUN */
    async getIce() {
      if (this.ice && performance.now() < this.iceExp) return this.ice;
      let turn = [], ttl = 0;
      if (/^https?:$/.test(location.protocol)) {
        const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const tm = setTimeout(() => ctl && ctl.abort(), 5000);
        try {
          const r = await fetch(new URL(YY.NET_CONFIG.turnEndpoint, location.href), { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
          if (r.ok) {
            const d = await r.json();
            if (Array.isArray(d.iceServers)) { turn = d.iceServers; ttl = d.ttl || 3600; }
          }
        } catch (_) { /* 本地打开或未配置：仅直连 */ }
        clearTimeout(tm);
      }
      this.turn = turn.length ? 'ok' : 'none';
      this.ice = turn.concat(YY.NET_CONFIG.stun);
      this.iceExp = performance.now() + (turn.length ? Math.max(60, ttl - 600) : 30) * 1000;
      return this.ice;
    },
    peerOpts() {
      return Object.assign({}, YY.NET_CONFIG.peer, { config: { iceServers: this.ice || YY.NET_CONFIG.stun, sdpSemantics: 'unified-plan' } });
    },
    /** 连接建立后查询实际线路：'direct' 直连 / 'relay' 经 TURN 中转 */
    async detectRoute() {
      const pc = this.conn && this.conn.peerConnection;
      if (!pc || !pc.getStats) return null;
      try {
        const stats = await pc.getStats();
        if(this.conn?.peerConnection!==pc)return null;
        let pair = null;
        stats.forEach((r) => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = stats.get(r.selectedCandidatePairId); });
        if (!pair) stats.forEach((r) => { if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = r; });
        if (!pair) return null;
        const loc = stats.get(pair.localCandidateId), rem = stats.get(pair.remoteCandidateId);
        const relay = (loc && loc.candidateType === 'relay') || (rem && rem.candidateType === 'relay');
        this.iceRtt = pair.currentRoundTripTime ?? null;
        this.protocol = loc && (loc.relayProtocol || loc.protocol);
        this.route = relay ? 'relay' : 'direct';
        return this.route;
      } catch (_) { return null; }
    },
    async load() {
      if (G.Peer) return;
      for (const u of YY.NET_CONFIG.cdn) {
        try { await loadScript(u); if (G.Peer) return; } catch (_) { /* 试下一个 */ }
      }
      throw new Error('无法开启在线对战，请检查网络后重试');
    },
    status(t) { if (this.onStatus) this.onStatus(t); },
    async host() {
      this.close();const attempt=this.attempt;this.role='host';
      if(YY.NET_CONFIG.loopback){
        this.code=genCode();
        this.conn=loopConn(this.code,'host',c=>{if(attempt!==this.attempt){c.close();return;}this.bindLoop(c);if(this.onOpen)this.onOpen();});
        return this.code;
      }
      await this.load();this.checkAttempt(attempt);this.status('正在连接…');
      await this.getIce();this.checkAttempt(attempt);this.status('正在创建房间…');
      return new Promise((resolve,reject)=>{
        this.cancelConnect=()=>reject(cancelled());
        const tryOpen=n=>{
          if(attempt!==this.attempt)return;
          const code=genCode(),peer=new G.Peer(YY.NET_CONFIG.prefix+code,this.peerOpts());this.peer=peer;
          peer.on('open',()=>{if(attempt!==this.attempt||this.peer!==peer)return;this.cancelConnect=null;this.code=code;resolve(code);});
          peer.on('error',err=>{
            if(attempt!==this.attempt||this.peer!==peer)return;
            if(err.type==='unavailable-id'&&n<4){peer.destroy();tryOpen(n+1);}
            else if(!this.code){this.cancelConnect=null;reject(new Error(errText(err)));}
            else this.status('连接错误：'+errText(err));
          });
          peer.on('connection',conn=>{
            if(attempt!==this.attempt||this.peer!==peer){conn.close();return;}
            if(this.conn?.open){conn.on('open',()=>{conn.send({t:'full'});setTimeout(()=>conn.close(),300);});return;}
            this.bind(conn);
          });
          peer.on('disconnected',()=>{if(attempt===this.attempt&&this.peer===peer&&!this.conn)try{peer.reconnect();}catch(_){}});
        };
        tryOpen(0);
      });
    },
    async join(code) {
      this.close();const attempt=this.attempt;this.role='guest';code=String(code||'').toUpperCase().trim();
      if(YY.NET_CONFIG.loopback){
        return new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>{if(attempt!==this.attempt)return;this.cancelConnect=null;const conn=this.conn;this.conn=null;conn?.close();reject(new Error('回环模式：找不到房间'));},3000);
          this.cancelConnect=()=>{clearTimeout(timer);reject(cancelled());};
          this.conn=loopConn(code,'guest',c=>{if(attempt!==this.attempt){c.close();return;}clearTimeout(timer);this.cancelConnect=null;this.bindLoop(c);resolve();});
        });
      }
      await this.load();this.checkAttempt(attempt);this.status('正在连接…');
      await this.getIce();this.checkAttempt(attempt);this.status('正在加入房间…');
      return new Promise((resolve,reject)=>{
        const peer=new G.Peer(undefined,this.peerOpts());this.peer=peer;
        let done=false,watchIce=null,timer=null;
        const finish=error=>{if(done)return;done=true;clearInterval(watchIce);clearTimeout(timer);if(attempt===this.attempt)this.cancelConnect=null;error?reject(error):resolve();};
        this.cancelConnect=()=>finish(cancelled());
        // Include signalling startup in the timeout; a peer that never opens
        // must not leave the lobby waiting forever.
        timer=setTimeout(()=>finish(new Error('连接超时：房主没有响应，请确认房间码或让房主重新创建房间')),15000);
        peer.on('open',()=>{
          if(done||attempt!==this.attempt)return;
          const conn=peer.connect(YY.NET_CONFIG.prefix+code,{reliable:true,serialization:'json'});
          this.bind(conn,()=>finish());this.status('已找到房间，正在连接房主…');
          watchIce=setInterval(()=>{
            if(done||attempt!==this.attempt){clearInterval(watchIce);return;}
            if(conn.peerConnection?.iceConnectionState==='failed')finish(new Error(YY.netFailText(this.turn)));
          },300);
        });
        peer.on('error',err=>{if(attempt!==this.attempt)return;if(!done)finish(new Error(errText(err)));else this.status('连接错误：'+errText(err));});
      });
    },
    bind(conn, cb) {
      this.conn = conn;
      conn.on('open', () => { if(this.conn!==conn)return;this.lastRecv = performance.now(); if (cb) cb(); if (this.onOpen) this.onOpen(); });
      this.bindLoop(conn);
      conn.on('error', () => {});
      // ICE 断开（对方掉线、切网络）时，DataChannel 的 close 可能迟迟不触发，由 App 的心跳超时兜底
    },
    bindLoop(conn) {
      this.lastRecv = performance.now();
      conn.on('data', (d) => {
        if(this.conn!==conn)return;
        this.lastRecv = performance.now();
        if (d && d.t === 'ping') { conn.send({ t: 'pong', ts: d.ts }); return; }
        if (d && d.t === 'pong') { this.rtt = this.rtt * 0.7 + ((performance.now() - d.ts) / 1000) * 0.3; return; }
        if (d && d.t === 'ka') return; // 心跳
        if (this.onMsg) this.onMsg(d);
      });
      conn.on('close', () => { if(this.conn!==conn)return;this.conn=null;if(this.onClose)this.onClose(); });
    },
    /** 距离上次收到对方任何消息的秒数 */
    idle() { return this.conn ? (performance.now() - (this.lastRecv || 0)) / 1000 : 0; },
    ping() { this.send({ t: 'ping', ts: performance.now() }); },
    statusText(rtt = this.rtt, delay) {
      const route = this.route === 'relay' ? '中转' : this.route === 'direct' ? '直连' : '线路检测中';
      const buffer = delay == null ? '' : ` · 缓冲 ${Math.round(delay * 1000)} ms`;
      return `往返 ${Math.round((rtt || 0) * 1000)} ms · ${route}${buffer}` + (this.queuedBytes > 4096 ? ' · 发送拥塞' : '');
    },
    diagnostics() {
      return `传输：${this.protocol || '检测中'}；底层网络往返：${this.iceRtt == null ? '未知' : Math.round(this.iceRtt * 1000) + ' ms'}；发送队列：${this.queuedBytes} 字节。应用往返明显高于底层往返时，检查设备掉帧或发送积压。`;
    },
    // 不让每一帧旧位置挤进可靠通道。只合并状态，击球/得分事件和累积按键计数保留。
    send(o) {
      if (!this.conn || !this.conn.open) return;
      if (o.t !== 'st' && o.t !== 'in') { try { this.conn.send(o); } catch (_) {} return; }
      const old = this.pending[o.t];
      if (old && o.t === 'st') o = { ...o, ev: [...(old.ev || []), ...(o.ev || [])] };
      this.pending[o.t] = o;
      this.flush();
    },
    flush() {
      if (!this.conn || !this.conn.open) return;
      this.queuedBytes = this.conn.dataChannel?.bufferedAmount || 0;
      if (this.queuedBytes <= 4096 && !(this.conn.bufferSize > 0)) {
        for (const type of ['in', 'st']) {
          if (!this.pending[type]) continue;
          try { this.conn.send(this.pending[type]); delete this.pending[type]; } catch (_) { break; }
        }
      }
      if (Object.keys(this.pending).length && !this.flushTimer) {
        this.flushTimer = setTimeout(() => { this.flushTimer = null; this.flush(); }, 16);
      }
    },
    close() {
      this.attempt++;const cancel=this.cancelConnect;this.cancelConnect=null;if(cancel)cancel();
      clearTimeout(this.flushTimer); this.flushTimer = null; this.pending = {}; this.queuedBytes = 0;
      this.route = null; this.iceRtt = null; this.protocol = null; this.rtt = 0.1;
      const c = this.conn; this.conn = null;
      try { if (c) c.close(); } catch (_) {}
      try { if (this.peer) this.peer.destroy(); } catch (_) {}
      this.peer = null; this.role = null; this.code = null;
    },
  });

  /** 是否在微信 / QQ 等应用内置浏览器中打开 */
  YY.inAppBrowser = function () {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    if (/MicroMessenger/i.test(ua)) return '微信';
    if (/\bQQ\//i.test(ua)) return 'QQ';
    if (/DingTalk/i.test(ua)) return '钉钉';
    return null;
  };
  YY.inAppHint = function () {
    const app = YY.inAppBrowser();
    return app ? `检测到在${app}内打开，若连接失败，请点右上角「…」选择「在浏览器打开」。` : '';
  };
  /** 找到房间但连接建立失败时的说明 */
  YY.netFailText = function () {
    const base = '无法连接房主，请检查网络后重试，或尝试连接同一个 Wi-Fi。';
    const hint = YY.inAppHint();
    return hint ? base + '\n' + hint : base;
  };

  function errText(err) {
    const m = {
      'peer-unavailable': '房间不存在或房主已离开', 'network': '网络连接失败', 'server-error': '在线对战暂不可用，请稍后再试',
      'browser-incompatible': '此浏览器无法进行在线对战，请更换浏览器重试', 'unavailable-id': '房间码已占用，请重新创建', 'socket-error': '连接失败，请检查网络后重试',
    };
    return m[err.type] || err.message || String(err);
  }

  // ---------- 快照 ----------
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const KIND = ['over', 'side', 'under'];
  // 当前生效的技能 / 状态（用于好友端绘制光环与特效）
  const buffOf = (p) => { const b = p.buff || {}; const k = Object.keys(b).filter((x) => b[x] > 0); return [k.join(','), k.length ? r3(Math.max(...k.map((x) => b[x]))) : 0]; };
  YY.snapshot = function (m, events) {
    return {
      d3: m.courtMode === '3d' ? { gait: 2, p:m.players.map(p=>[r3(p.z||0),r3(p.vz||0),p.aim3D||null,p.swing?.contact?.z??null,p.input3D||null,p.castPose3D||null,p.swing?.strike3D||null,...(p.scissorAt3D!=null?[r3(p.scissorAt3D)]:[])]), s:[r3(m.shuttle.z||0),r3(m.shuttle.vz||0),m.shuttle.ver??0], pace:r3(m.shuttleScale()), l:m.landMark?.z??0, pl:m.pred?.hidden?null:m.pred?.landZ??null } : null,
      t: 'st', nt: performance.now() / 1000, ht: r3(m.time), ph: m.phase, sc: m.score.slice(), sv: m.server, st: r3(m.serveT), sg: m.serving ? 1 : 0,
      ...(typeof m.serving?.power === 'number' ? { sp: m.serving.power } : {}),
      ry: m.rally, w: m.winner, names: m.names, hc: m.hitCount, titles:YY.titleIds?YY.titleIds(m.titles):[null,null],
      gear: m.players.map(p=>p.gear),
      p: m.players.map((p) => [
        r3(p.x), r3(p.y), r3(p.vx), r3(p.vy), p.onGround ? 1 : 0, Math.round(p.stamina),
        p.swing ? [r3(p.swing.t), KIND.indexOf(p.swing.kind), p.swing.dur, p.swing.serve ? 1 : 0,
          p.swing.contact ? [r3(p.swing.contact.x), r3(p.swing.contact.y), r3(p.swing.contact.t), ...(p.swing.contact.force!=null?[r3(p.swing.contact.force)]:[])] : null, p.swing.style || 0, p.swing.fromStyle || 0, p.swing.fromDur || 0,p.swing.q??null,p.swing.btn||null,...(p.swing.rewritten?[1]:[])] : 0,
        r3(p.runPhase), r3(p.flash), r3(p.land),
        p.motion ? [p.motion.speed, p.motion.accel, p.motion.air, p.motion.land, p.motion.split, ...(m.courtMode==='3d'?[p.motion.lateral||0,p.motion.bank||0]:p.motion.scissor!=null?[0,0,p.motion.scissor]:[])].map(r3) : null,
      ]),
      ...(m.courtMode==='3d'?{stamina:m.players.map(p=>[r3(Math.max(0,p.stamDelay)),p.shotQueue3D?[p.shotQueue3D.btn,r3(p.shotQueue3D.until)]:null])}:{}),
      s: [r3(m.shuttle.x), r3(m.shuttle.y), r3(m.shuttle.vx), r3(m.shuttle.vy), m.shuttle.live ? 1 : 0, m.shuttle.held ? 1 : 0, r3(m.shuttle.speed || 0), m.shuttle.lastHitter, m.shuttle.netHit ? 1 : 0, m.shuttle.crossedNet ? 1 : 0, m.shuttle.shot || 0, m.shuttle.isServe ? 1 : 0],
      lm: m.landMark ? [r3(m.landMark.x), m.landMark.inB ? 1 : 0, r3(m.landMark.t)] : 0,
      pl: m.pred && m.shuttle.live && !m.pred.hidden ? r3(m.pred.landX) : null, // 技能藏起的落点，好友端也看不到
      fx: [m.players.map(p => [r3(p.energy || 0), ...buffOf(p)]), r3(m.slowT || 0), m.slowFor ?? -1, m.shuttle.fire ? 1 : 0, r3(m.shuttle.feint || 0), m.shuttle.meteor ? 1 : 0, m.skillsOn ? 1 : 0],
      k: YY.skPack ? YY.skPack(m) : 0,
      ev: events,
      rtt: r3(Net.rtt),
    };
  };
  YY.applyStats = (m, st) => { if (st) m.stats = st; };

  /** 好友端的可渲染比赛视图（接口与 Match 一致） */
  const stamp = (sn) => sn.nt ?? sn.ht;
  class GuestView {
    constructor() {
      this.players = [0, 1].map((i) => ({ idx: i, side: i ? 1 : -1, dir: i ? -1 : 1, x: i ? 2.8 : -2.3, y: 0, vx: 0, vy: 0, onGround: true, stamina: 100, swing: null, runPhase: 0, flash: 0, land: 0 }));
      this.shuttle = { x: -1.9, y: 0.95, vx: 0, vy: 0, live: false, held: true, netHit: false, crossedNet: false, speed: 0, lastHitter: -1 };
      this.titles=[null,null];this.score = [0, 0]; this.server = 0; this.phase = 'serve'; this.serveT = 0; this.serving = null; this.rally = 0;
      this.opt = { target: 7, cap: 11 }; this.names = ['房主', '你']; this.practice = false; this.time = 0;
      this.landMark = null; this.pred = null; this.hint = null; this.winner = -1;
      this.buf = []; this.clockOff = null; this.stats = null; this.longest = 0;
      this.pendingEvents = []; this.events = []; this.ents = []; this.sk = null;
      this.delay = 0.025; this.jitter = 0; this.lastArrival = null; this.lastStamp = null; this.renderStamp = -Infinity;
    }
    serveMeter() { const u = this.serveT * 1.15; return 1 - Math.abs((u % 2) - 1); }
    halfOf(i) { return this.sk && this.sk.half ? this.sk.half[i] : YY.C.HALF; }
    push(sn, now = performance.now() / 1000) {
      const time = stamp(sn);
      // 同一连接晚到的旧快照不能把画面倒回去。
      if (sn.nt != null && this.buf.length && time < stamp(this.buf[this.buf.length - 1])) return;
      if (this.lastArrival !== null && time > this.lastStamp) {
        const gap = now - this.lastArrival;
        const variation = Math.abs(gap - (time - this.lastStamp));
        this.jitter += (variation - this.jitter) * 0.15;
        const target = YY.clamp((time - this.lastStamp) + this.jitter * 2, 0.025, 0.08);
        this.delay += (target - this.delay) * (target > this.delay ? 0.5 : 0.05);
      }
      this.lastArrival = now; this.lastStamp = time;
      const off = time - now;
      if (this.clockOff === null || off > this.clockOff || Math.abs(off - this.clockOff) > 1) this.clockOff = off;
      else this.clockOff += (off - this.clockOff) * 0.02;
      if (this.buf.length && sn.ht < this.buf[this.buf.length - 1].ht) {
        this.buf = []; this.pendingEvents = []; this.events = []; this.renderStamp = -Infinity;
      }
      // Older hosts counted many more steps per metre. Reconstruct their
      // visual phase once per snapshot, using court displacement at game time.
      if (sn.d3 && !sn.d3.gait) {
        const prev=this.buf.at(-1), elapsed=sn.ht-(prev?.ht??sn.ht);
        sn={...sn,p:sn.p.map((player,i)=>{
          const frame=player.slice(), last=prev?.d3 && prev.p[i];
          frame[7]=last ? last[7] : 0;
          if(last && prev.ph===sn.ph && elapsed>0 && elapsed<.2)
            frame[7]+=YY.courtStepPhase(player[0]-last[0],sn.d3.p[i][0]-prev.d3.p[i][0],elapsed,i?-1:1);
          return frame;
        })};
      }
      this.buf.push(sn);
      if (sn.ev && sn.ev.length) this.pendingEvents.push({ t: time, events: sn.ev });
      if (this.buf.length > 30) this.buf.shift();
    }
    update(now = performance.now() / 1000) {
      if (!this.buf.length) return;
      const rt = Math.max(this.renderStamp, now + this.clockOff - this.delay);
      let a = this.buf[0], b = a;
      for (let i = 0; i < this.buf.length; i++) {
        if (stamp(this.buf[i]) <= rt) a = this.buf[i];
        if (stamp(this.buf[i]) >= rt) { b = this.buf[i]; break; }
        b = this.buf[i];
      }
      const u = stamp(b) > stamp(a) ? YY.clamp((rt - stamp(a)) / (stamp(b) - stamp(a)), 0, 1) : 1;
      const L = (x, y) => x + (y - x) * u;
      // 离散状态取当前时刻已发生的快照，不能提前套用下一帧的击球/撞网结果。
      const cur = u < 1 ? a : b;
      const reset = a.ph !== b.ph && b.ph === 'serve';
      this.time = L(a.ht, b.ht);
      this.renderStamp = L(stamp(a), stamp(b));
      if (cur.rules) Object.assign(this.opt, cur.rules);
      this.phase = cur.ph; this.score = cur.sc; this.server = cur.sv;
      this.serveT = a.ph === b.ph ? L(a.st, b.st) : cur.st;
      this.serving = !cur.sg ? null : typeof cur.sp === 'number' ? { power: cur.sp } : {};
      this.rally = cur.ry; this.hitCount = cur.hc; this.winner = cur.w;
      if (cur.names) this.names = [cur.names[0] === '你' ? '房主' : cur.names[0], '你'];
      for (let i = 0; i < 2; i++) {
        const p = this.players[i], pa = a.p[i], pb = b.p[i], pc = cur.p[i];
        if(cur.gear)p.gear=cur.gear[i];
        else if(cur.pp?.[i] && 'gear' in cur.pp[i])p.gear=cur.pp[i].gear;
        const spatial = a.d3 && b.d3;
        const recall = snap => snap.k?.p?.[i]?.[12]?.club?.recallAt;
        const continuous = !reset && recall(a) === recall(b) && !!a.d3===!!b.d3 &&
          (!spatial || Math.hypot(pa[0]-pb[0],pa[1]-pb[1],a.d3.p[i][0]-b.d3.p[i][0])<1.5);
        p.x = continuous ? L(pa[0], pb[0]) : pc[0]; p.y = continuous ? L(pa[1], pb[1]) : pc[1];
        p.vx = spatial && continuous ? L(pa[2],pb[2]) : pc[2];
        p.vy = spatial && continuous && pa[4]===pb[4] ? L(pa[3],pb[3]) : pc[3];
        p.onGround = !!pc[4]; p.stamina = pc[5];
        if (cur.d3) {
          const pose=cur.d3.p[i];
          p.z=spatial && continuous ? L(a.d3.p[i][0],b.d3.p[i][0]) : pose[0];
          p.vz=spatial && continuous ? L(a.d3.p[i][1],b.d3.p[i][1]) : pose[1];
        }
        const sw = pc[6];
        const sameSwing = pa[6] && pb[6] && pb[6][0] >= pa[6][0] && pa[6][1] === pb[6][1];
        p.swing = sw ? {
          t: sameSwing ? L(pa[6][0], pb[6][0]) : sw[0], kind: KIND[sw[1]] || 'over', dur: sw[2], serve: !!sw[3],
          contact: sw[4] ? { x: sw[4][0], y: sw[4][1], t: sw[4][2] } : null, style: sw[5] || null, fromStyle: sw[6] || null, fromDur: sw[7] || null, q: sw[8] ?? undefined,btn:sw[9]||null,rewritten:!!sw[10], // 技术动作（旧服务器没有该字段）
        } : null;
        if(p.swing?.contact && sw[4][3]!=null)p.swing.contact.force=sw[4][3];
        p.sideReady=!!cur.sideReady?.[i];
        p.runPhase = continuous ? L(pa[7], pb[7]) : pc[7]; p.flash = pc[8]; p.land = pc[9];
        p.stamDelay=cur.stamina?.[i]?.[0]||0; const queued=cur.stamina?.[i]?.[1];p.shotQueue3D=Array.isArray(queued)?{btn:queued[0],until:queued[1]}:null;
        p.motion = null;
        if (pc[10]) {
          p.motion = {};
          ['speed', 'accel', 'air', 'land', 'split', 'lateral', 'bank','scissor'].slice(0, pc[10].length).forEach((key, k) => {
            const velocity = spatial && (k < 2 || k >= 5);
            const blend = continuous && Number.isFinite(pa[10]?.[k]) && Number.isFinite(pb[10]?.[k]) &&
              (velocity || (pa[4] === pb[4] && Math.abs(pb[10][k] - pa[10][k]) < .1));
            p.motion[key] = blend ? L(pa[10][k], pb[10][k]) : pc[10][k];
          });
        }
      }
      const s = this.shuttle, sa = a.s, sb = b.s;
      const sc = cur.s;
      const sameFlight = a.hc === b.hc && a.ph === b.ph && sa[4] === sb[4] && sa[5] === sb[5] &&
        sa[7] === sb[7] && sa[8] === sb[8] && sa[10] === sb[10] && Math.abs(sa[0] - sb[0]) <= 3 &&
        (!a.d3 || !b.d3 || a.d3.s[2] === b.d3.s[2] && Math.abs(a.d3.s[0]-b.d3.s[0]) <= 3);
      // 只在同一次飞行内插值，禁止跨发球、触拍、撞网或重置连出虚假的穿网轨迹。
      s.x = sameFlight ? L(sa[0], sb[0]) : sc[0]; s.y = sameFlight ? L(sa[1], sb[1]) : sc[1];
      s.vx = sc[2]; s.vy = sc[3]; s.live = !!sc[4]; s.held = !!sc[5]; s.speed = sc[6]; s.lastHitter = sc[7];
      s.netHit = !!sc[8]; s.crossedNet = !!sc[9]; s.shot = sc[10] || null; // 球路类型：好友端据此绘制搓球翻滚等
      s.isServe = sc[11] == null ? s.shot === 'sserve' || s.shot === 'lserve' : !!sc[11];
      this.landMark = cur.lm ? { x: cur.lm[0], inB: !!cur.lm[1], t: cur.lm[2] } : null;
      this.pred = cur.pl != null ? { landX: cur.pl } : null;
      if (cur.fx) {
        for (let i = 0; i < 2; i++) {
          const f = cur.fx[0][i], p = this.players[i];
          p.energy = f[0]; p.buff = {};
          if (f[1]) for (const k of f[1].split(',')) p.buff[k] = f[2] || 0.1;
        }
        this.slowT = cur.fx[1]; this.slowFor = cur.fx[2];
        s.fire = !!cur.fx[3]; s.feint = cur.fx[4]; s.meteor = !!cur.fx[5]; this.skillsOn = !!cur.fx[6];
      }
      // 技能装置、规则改动（短场 / 平移 / 防火墙…）、受控球与完整状态
      if (YY.skUnpack) YY.skUnpack(this, a.k, cur === a ? a.k : b.k, u);
      // Keep discrete triggers on the current tick. Only interpolate the age
      // and travel of already-visible devices between snapshots of the same rally.
      if(u>0&&u<1&&a.ph===b.ph&&a!==b&&b.k?.e){
        const movingDevice=e=>e.k==='mini'||['tianan','jiaoyan','fanlun','luchao','qianhua','xingyin'].includes(e.sid);
        if(this.ents?.some(movingDevice)){
          const next=new Map(b.k.e.filter(movingDevice).map(e=>[e.id,e]));
          this.ents=this.ents.map(e=>{
            const n=next.get(e.id);if(!n||n.k!==e.k)return e;
            return {...e,age:L(e.age,n.age),x:L(e.x,n.x),y:L(e.y,n.y),z:L(e.z||0,n.z||0),
              ...(e.k==='paperPuppet'?{poise:L(e.poise||0,n.poise||0)}:{}),
              ...(e.k==='paperCart'?{travel:L(e.travel||0,n.travel||0)}:{})};
          });
        }
        if(s.ctl?.k==='botanyCup'&&b.k.c?.k==='botanyCup'&&b.k.c.e===s.ctl.e)s.ctl={...s.ctl,t:L(s.ctl.t,b.k.c.t)};
        if(s.ctl?.k==='orbit'&&b.k.c?.k==='orbit'&&s.ctl.o===b.k.c.o){
          const c=s.ctl,next=b.k.c;
          s.ctl={...c,a:L(c.a,next.a),w:L(c.w,next.w),spun:L(c.spun||0,next.spun||0),t:L(c.t,next.t)};
        }
      }
      if (this.skillsOn && this.kits) this.players.forEach((p, i) => { if (p.kit && this.kits[i]) p.kit.act = p.cnt?.borrow?.act||this.kits[i]; });
      this.courtMode=cur.d3?'3d':'2d';
      if (cur.d3) {
        const d=cur.d3, endpoints=a.d3 && b.d3;
        for (let i=0;i<2;i++) {
          const p=this.players[i], pose=d.p[i];
          p.aim3D=pose[2]; p.input3D=pose[4]; p.castPose3D=pose[5]; p.scissorAt3D=pose[7]??null;
          if (p.swing) p.swing.strike3D=pose[6]||null;
          if (p.swing?.contact && pose[3]!=null) p.swing.contact.z=pose[3];
        }
        s.z=sameFlight && endpoints ? L(a.d3.s[0],b.d3.s[0]) : d.s[0];
        s.vz=sameFlight && endpoints ? L(a.d3.s[1],b.d3.s[1]) : d.s[1];
        if(sameFlight && endpoints){s.vx=L(sa[2],sb[2]);s.vy=L(sa[3],sb[3]);}
        s.ver=d.s[2]; s.space3D=true; s.flightScale=d.pace;
        if(this.landMark)this.landMark.z=d.l;
        if(this.pred)this.pred.landZ=d.pl;
      }
      this.titles=YY.titleIds?YY.titleIds(cur.titles):[null,null];
      if (cur.ch && YY.lookOf) { if (this.chars !== cur.ch.join()) { this.chars = cur.ch.join(); this.looks = cur.ch.map((id) => YY.lookOf(id)); this.charIds = cur.ch.slice(); } }
      while (this.pendingEvents.length && this.pendingEvents[0].t <= this.renderStamp) {
        this.events.push(...this.pendingEvents.shift().events);
      }
    }
  }
  YY.GuestView = GuestView;
})(window);
