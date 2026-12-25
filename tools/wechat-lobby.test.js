'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');
const copy = value => JSON.parse(JSON.stringify(value));
function lobby(options = {}, seat = 0) {
  const h = loadGame(options), a = h.app, Y = h.YY, sent = [];
  a.net.player = seat; a.net.code = 'ABCD'; a.net.status = 'connected';
  a.net.features = ['gear-v1', 'skill-kit-v2', 'court3d-v1'];
  a.net.send = packet => { sent.push(copy(packet)); return true; };
  a.roomState = { phase:'lobby', revision:3, rules:{skills:true, courtMode:'2d', target:7}, venue:'arena', players:[
    {char:'lingfeng', kit:Y.char('lingfeng').acts.slice(0, 2), connected:true, ready:false},
    {char:'canglan', kit:Y.char('canglan').acts.slice(0, 2), connected:true, ready:true},
  ] };
  a.show('lobby'); h.frames();
  return { ...h, sent };
}

test('room skill cards fill the first vacancy, show details when full and can save a single skill', () => {
  for (const seat of [0, 1]) {
    const h = lobby({}, seat), a = h.app, before = copy(a.roomKit(seat)), third = h.YY.char(a.roomState.players[seat].char).acts[2];
    try {
      h.click('room-kit-1'); assert.equal(a.ui.picker.slot, 1);
      h.click('pick-' + third); assert.deepEqual(copy(a.ui.picker.sel),before);
      assert.equal(a.ui.picker.focus,third);assert.equal(h.sent.length,0);
      assert.ok(!a.ui.buttons.some(b=>b.id==='kit-edit'||b.id.startsWith('equip-')));
      h.click('pick-'+before[1]);assert.deepEqual(copy(a.ui.picker.sel),before);
      h.click('kit-slot-1');assert.deepEqual(copy(a.ui.picker.sel),[before[0],null]);
      if (seat === 1) assert.deepEqual(h.sent[0], {t:'ready', revision:3, ready:false});
      assert.ok(!a.ui.buttons.some(b=>b.id.startsWith('equip-')));
      h.click('pick-'+before[0]);assert.deepEqual(copy(a.ui.picker.sel),[before[0],null]);
      const row = a.ui.buttons.find(b => b.id === 'pick-'+third);
      const point = [1, row.x + row.w - 4, row.y + row.h / 2];
      h.touch('Start',[point]);h.touch('End',[point]);h.frames();
      assert.deepEqual(copy(a.ui.picker.sel),[before[0],third]);
      assert.equal(a.ui.picker.focus,third);
      h.click('pick-'+third);assert.deepEqual(copy(a.ui.picker.sel),[before[0],third]);
      assert.equal(h.sent.filter(p => p.t === 'configure').length, 0);
      h.click('kit-close');assert.deepEqual(copy(a.roomKit(seat)),before);
      h.click('room-kit');h.click('kit-slot-1');h.click('pick-'+third);h.click('kit-slot-0');h.click('kit-ok');
      const configs = h.sent.filter(p => p.t === 'configure');
      assert.equal(configs.length, 1); assert.deepEqual(configs[0].kit,[null,third]);
      assert.equal(a.ui.picker, null); assert.equal(a.screen, 'lobby');
    } finally { a.destroy(); }
  }
});

test('room popups block underlying controls, preserve skill details navigation and reject stale or disconnected edits', () => {
  const h = lobby(), a = h.app;
  try {
    const underlying = a.ui.buttons.find(b => b.id === 'invite');
    h.click('room-kit');
    assert.ok(!a.ui.buttons.some(b => b.id === 'room-ready'));
    h.touch('Start', [[4, underlying.x + 2, underlying.y + 2]]); h.touch('End', [[4, underlying.x + 2, underlying.y + 2]]);
    assert.equal(h.sent.length, 0);
    const pk = a.ui.picker;
    h.click('pick-info-' + pk.sel[0]); h.click('skill-info-close'); assert.equal(a.ui.picker, pk);
    a.net.status = 'reconnecting'; h.frames(2);
    assert.ok(a.ui.buttons.find(b => b.id === 'kit-ok').disabled);
    h.click('kit-close'); a.net.status = 'connected'; h.frames(2); h.click('room-kit');
    a.roomState.players[0].char = 'canglan'; h.frames(2);
    assert.ok(a.ui.buttons.find(b => b.id === 'kit-ok').disabled); h.click('kit-close');
    a.roomState.rules.skills = false; h.frames(2); assert.ok(!a.ui.buttons.some(b => b.id === 'room-kit'));
    assert.equal(h.sent.length, 0);
  } finally { a.destroy(); }
});

test('peer skill icons open a live read-only popup', () => {
  const h = lobby(), a = h.app;
  try {
    h.click('room-peek-1'); assert.equal(a.ui.picker.readOnly, true);
    assert.ok(!a.ui.buttons.some(b => /^pick-(?!info)/.test(b.id)));
    a.roomState.players[1].char = 'zhu'; a.roomState.players[1].kit = h.YY.char('zhu').acts.slice(1); h.frames(2);
    assert.equal(a.ui.picker.char, 'zhu'); assert.deepEqual(copy(a.ui.picker.sel), copy(a.roomState.players[1].kit));
    h.click('kit-ok'); assert.equal(h.sent.length, 0);
  } finally { a.destroy(); }
});

test('room skills show the complete mode-specific prose on inspection and preserve it across the lesson', t => {
  const h = lobby({ width: 844, height: 390, safe: true }), { app: a, YY: Y } = h, u = a.ui;
  t.after(() => a.destroy());
  const kit = ['pingyi', 'zipao'], skill = kit[0];
  Object.assign(a.roomState.players[0], { char: 'xiaohong', kit });
  a.roomState.rules.courtMode = '3d';
  a.skillInfoMode = '2d';
  h.click('room-kit');
  const draft = u.picker, saved = copy(draft.sel);
  const details = u.buttons.find(b => b.id === 'pick-info-' + skill);
  const select = u.buttons.find(b => b.id === 'pick-' + skill);
  assert.equal(u.skillProseLayouts.get('kit-effect').text,Y.skillDescription(skill,'3d').prose);
  assert.ok(details.x+details.w<select.x);
  h.texts.length=0;u.draw();
  assert.ok(u.regions.find(r=>r.id==='kit-effect')?.max>0);
  assert.deepEqual(copy(draft.sel),saved);
  assert.equal(h.sent.length,0);
  h.click(details.id);
  assert.equal(u.info.mode, '2d');
  const region = u.regions.find(r => r.id === 'skill-info'), tryButton = u.buttons.find(b => b.id === 'skill-try');
  assert.ok(region.max > 0 && region.y + region.h < tryButton.y);
  u.scroll['skill-info'] = region.max;
  h.texts.length = 0;
  u.draw();
  assert.match(h.texts.join(''), /次数用尽仍可染色/);
  const notes = u.skillProseLayouts.get('skill-info').cards.find(c => c.tag === '说明事项');
  u.scroll['skill-info'] = Math.max(0, notes.top - region.h + 10);
  h.texts.length = 0; u.draw();
  assert.ok(h.texts.join('').includes('紫色扣20能量'));
  h.click('skill-info-close');
  assert.equal(u.picker, draft);
  assert.deepEqual(copy(draft.sel),saved);
});

test('readiness states are large and explicit; icon targets and modal controls fit phone safe areas', () => {
  for (const [width, height] of [[667,375], [844,390], [932,430], [1024,768]]) {
    const h = lobby({width, height, safe:true}), a = h.app, u = a.ui;
    try {
      const labels = [], text = u.text;
      u.text = function (label, x, y, size, ...args) { labels.push({label, size}); return text.call(this, label, x, y, size, ...args); };
      h.frames(2);
      for (const label of ['未准备', '已准备']) assert.ok(labels.some(t => t.label === label && t.size >= 20));
      for (const id of ['room-character', 'room-kit', 'room-kit-1']) {
        const b = u.buttons.find(b => b.id === id); assert.ok(b.w*u.scale >= 44 && b.h*u.scale >= 44);
      }
      a.roomState.players[1].away = true; h.frames(2); assert.ok(labels.some(t => t.label === '暂时离开'));
      a.roomState.players[1].connected = false; h.frames(2); assert.ok(labels.some(t => t.label === '连接中'));
      for (const id of ['room-character', 'room-kit', 'room-kit-1']) {
        h.click(id);
        const menu = h.YY.platform.viewport().nativeMenu;
        for (const b of u.buttons.filter(b => !b.disabled && b.id !== 'modal-block')) {
          assert.ok(b.x >= 0 && b.y >= 0 && b.x+b.w <= u.W+1 && b.y+b.h <= u.H+1, width+' '+b.id);
          const x = u.originX+b.x*u.scale, y = u.originY+b.y*u.scale;
          assert.ok(x+b.w*u.scale <= menu.left || x >= menu.right || y >= menu.bottom || y+b.h*u.scale <= menu.top, 'native menu '+b.id);
        }
        h.click(id === 'room-character' ? 'roster-cancel' : 'kit-close');
      }
    } finally { a.destroy(); }
  }
});

test('switching loadout tabs retains both drafts, cancel discards both and save sends one room update', t => {
  const h=lobby(), {app:a, YY:Y}=h, p=Y.Profile, char=a.roomState.players[0].char;
  t.after(()=>a.destroy());
  const before=copy(a.roomKit(0)), gear=copy(p.gear(char)), third=Y.char(char).acts[2];
  const change=()=>{
    h.click('room-gear');h.click('gcat-tension');h.click('kit-edit');h.click('tpre-26');
    h.click('gcat-skill');h.click('kit-slot-1');h.click('pick-'+third);
    h.click('gcat-string');h.click('gitem-s_rep');
    h.click('gcat-skill');
    assert.deepEqual(copy(a.ui.picker.sel),[before[0],third]);
    assert.equal(a.ui.picker.gear.tension,26);assert.equal(h.sent.length,0);
  };
  change();h.click('kit-close');
  assert.deepEqual(copy(p.gear(char)),gear);assert.deepEqual(copy(a.roomKit(0)),before);
  change();h.click('kit-ok');
  assert.equal(h.sent.length,1);assert.equal(h.sent[0].t,'configure');
  assert.deepEqual(h.sent[0].kit,[before[0],third]);assert.deepEqual(h.sent[0].gear,{...gear,string:'s_rep',tension:26});
});

test('rules with skills disabled still allow gear changes, while the opposing seat has live view-only gear', t => {
  const h=lobby(),{app:a,YY:Y}=h,room=a.roomState;
  t.after(()=>a.destroy());
  room.rules.skills=false;room.players[1].gear=Y.Profile.gear(room.players[1].char);
  h.click('room-peer-gear');assert.equal(a.ui.picker.tab,'racket');
  h.click('gcat-tension');assert.ok(a.ui.buttons.find(b=>b.id==='tension-plus').disabled);
  room.players[1].gear={...room.players[1].gear,tension:28};h.frames(2);assert.equal(a.ui.picker.gear.tension,28);
  h.click('kit-ok');assert.equal(h.sent.length,0);
  h.click('room-gear');assert.ok(a.ui.buttons.find(b=>b.id==='gcat-skill').disabled);
  h.click('gcat-tension');h.click('kit-edit');h.click('tpre-26');h.click('kit-ok');
  assert.equal(h.sent.length,1);assert.equal(h.sent[0].gear.tension,26);assert.ok(!('kit' in h.sent[0]));
});

test('equipped skill cards carry tilted order badges and two empty slots refill in tap order',t=>{
  const h=lobby(),u=h.app.ui,badges=[],drawBadge=u.orderBadge;
  t.after(()=>h.app.destroy());
  u.orderBadge=function(n,x,y){badges.push({n,x,y});return drawBadge.call(this,n,x,y);};
  const checkBadges=()=>{
    badges.length=0;u.draw();
    for(const id of h.YY.char(u.picker.char).acts){
      const b=u.buttons.find(b=>b.id==='pick-'+id),expected=u.picker.sel.indexOf(id)+1;
      const inside=badges.filter(v=>v.x>b.x&&v.x<b.x+b.w&&v.y>b.y&&v.y<b.y+b.h);
      assert.deepEqual(inside.map(v=>v.n),expected?[expected]:[]);
    }
  };
  h.click('room-kit');const [a,b]=u.picker.sel;
  h.click('kit-slot-0');checkBadges();
  assert.deepEqual(copy(u.picker.sel),[null,b]);
  h.click('kit-slot-1');checkBadges();assert.deepEqual(copy(u.picker.sel),[null,null]);
  h.click('pick-'+b);checkBadges();h.click('pick-'+a);checkBadges();
  assert.deepEqual(copy(u.picker.sel),[b,a]);h.click('kit-ok');assert.deepEqual(h.sent.at(-1).kit,[b,a]);
});

test('准备大厅按各自座位身份选皮肤立绘，不再把本地皮肤泄露给同角色对手', () => {
  for (const seat of [0, 1]) for (const [mine, theirs] of [[true, false], [false, true], [true, true], [false, false]]) {
    const h = loadGame(), a = h.app, Y = h.YY;
    try {
      a.net.player = seat; a.net.code = 'ABCD'; a.net.status = 'connected';
      a.net.features = ['gear-v1', 'skill-kit-v2', 'court3d-v1']; a.net.reconnectRemaining = () => null;
      const skinAt = s => seat === s ? (mine ? 'on' : 'off') : (theirs ? 'on' : 'off');
      a.roomState = { phase: 'lobby', revision: 3, rules: { skills: true, courtMode: '2d', target: 7 }, venue: 'arena', players: [
        { char: 'xiaohong', connected: true, ready: false, identity: { id: 'YY0000000000000001', nickname: '甲', prism: skinAt(0) } },
        { char: 'xiaohong', connected: true, ready: false, identity: { id: 'YY0000000000000002', nickname: '乙', prism: skinAt(1) } },
      ] };
      Y.Profile.d.skins = { prism: mine ? 'on' : 'off' };
      a.show('lobby');
      const figures = [], tiles = [];
      const home = a.ui.homeFigure; a.ui.homeFigure = function (id, ...args) { figures.push(args[4]); return home.call(this, id, ...args); };
      const round = a.ui.roundPortrait; a.ui.roundPortrait = function (id, ...args) { tiles.push(args[5]); return round.call(this, id, ...args); };
      a.ui.draw();
      const localArt = mine ? 'prism' : 'xiaohong', oppArt = theirs ? 'prism' : 'xiaohong';
      assert.deepEqual(figures, [localArt, oppArt], `seat ${seat}: 大立绘按座位皮肤`);
      assert.deepEqual(tiles, [localArt, localArt, oppArt, oppArt], `seat ${seat}: 头像也按座位皮肤`);
    } finally { h.app.dispose?.(); a.destroy(); }
  }
});

test('本机准备界面（无对手身份）仍按本地皮肤状态预览', () => {
  const h = loadGame(), a = h.app, Y = h.YY;
  try {
    Y.Profile.d.skins = { prism: 'on' };
    if (!Y.Profile.d.chars.includes('xiaohong')) Y.Profile.d.chars.push('xiaohong');
    Y.Profile.d.sel.char = 'xiaohong';
    a.show('ai');
    const figures = [];
    const home = a.ui.homeFigure; a.ui.homeFigure = function (id, ...args) { figures.push(args[4]); return home.call(this, id, ...args); };
    a.ui.draw();
    assert.ok(figures.includes('prism'), '本机准备卡仍使用本地皮肤立绘');
  } finally { a.destroy(); }
});
