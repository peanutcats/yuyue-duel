'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./wechat-test-harness');

function bulletin(t, width, height) {
  const h = loadGame({ width, height, safe: true, showAnnouncement: true,
    timeOrigin: Date.parse('2026-12-23T12:00:00+08:00') });
  t.after(() => h.app.destroy());
  assert.equal(h.app.screen, 'announcement');
  return h;
}

function renderedText(h) {
  h.texts.length = 0;
  h.app.ui.draw();
  return h.texts.join('');
}

test('version highlights, skills and fixes are accessible offline and alongside a remote notice', t => {
  const h = bulletin(t, 844, 390), a = h.app, ui = a.ui;
  const intro = renderedText(h);
  assert.ok(intro.includes('v' + a.account.config.version));
  assert.match(intro, /七阶卡牌登场.*取消卡牌容量.*主动卡.*八位馆主/);
  assert.match(intro, /132 张能力卡.*17 套组合.*冷却后可重复使用.*本场结束后消失/);
  assert.doesNotMatch(intro, /一次性卡用完消失/);
  assert.match(intro, /大师对手.*调整站位.*馆主徽章.*黑市商人夜枭.*随机失去一张常驻卡/);
  assert.match(intro, /羽印换牌.*首次花 5 羽印.*每次多花 5 羽印.*50 羽印/);
  h.click('announcement-tab-skills');
  assert.match(renderedText(h), /折线回击.*棘轮悠悠.*重力换班/);
  assert.ok(!ui.buttons.some(b => b.id === 'announcement-tide'));
  a.remoteAnnouncement = { notices: [{title:'本周赛程',body:'周日开赛'}] };
  assert.match(renderedText(h), /折线回击/);
  h.click('announcement-tab-fixes');
  assert.match(renderedText(h), /篮板空接.*孙大帅.*扣杀.*构筑界面.*契约卡.*对局提示/);
  assert.match(renderedText(h), /月澜汐影.*原路退出.*去衣橱.*获取条件.*羽冠秘典/);
  h.click('announcement-tab-news');
  assert.match(renderedText(h), /本周赛程.*周日开赛.*七阶卡牌登场/);
  a.remoteAnnouncement.notices.push({title:'黑市挑战与羽印换牌',body:'本周奖励'});
  const combined = renderedText(h);
  assert.match(combined, /本周奖励/);
  assert.equal(combined.split('黑市挑战与羽印换牌').length, 2);
  h.click('announcement-tide');
  assert.equal(a.screen, 'forge');
  h.click('back');
  assert.equal(a.screen, 'announcement');
  h.click('announcement-tab-fixes');
  h.click('back');
  assert.equal(a.screen, 'menu');
  h.click('announcement');
  assert.ok(ui.buttons.some(b => b.id === 'announcement-tempest'));
});

test('each bulletin tab scrolls to the final line independently without covering the footer', t => {
  for (const [width,height] of [[568,320],[667,375],[844,390],[932,430],[1024,768]]) {
    const h = bulletin(t, width, height), ui = h.app.ui;
    const positions = {};
    for (const tab of ['news','skills','fixes']) {
      h.click('announcement-tab-' + tab);
      const region = ui.regions.find(r => r.id.startsWith('announcement-'));
      const { id,x,y,w,h:height,max } = region;
      assert.equal(ui.scroll[id], 0);
      const start = [1,x+w/2,y+height-12], end = [1,start[1],start[2]-max-20];
      h.touch('Start', [start]);
      h.touch('Move', [end]);
      h.touch('End', [end]);
      h.frames(2);
      const draw = ui.richDraw, lines = [];
      ui.richDraw = function (rows, left, top, lead, size, ...args) {
        lines.push(top + (rows.length-1)*lead + size/2);
        return draw.call(this, rows, left, top, lead, size, ...args);
      };
      assert.ok(!renderedText(h).includes('上滑查看更多'));
      ui.richDraw = draw;
      assert.equal(ui.scroll[id], max);
      positions[tab] = max;
      const footer = ui.buttons.find(b => b.id === 'back');
      assert.ok(lines.at(-1) > y && lines.at(-1) <= y+height && y+height < footer.y);
      assert.ok(ui.buttons.some(b => b.id === 'mute-announcement'));
    }
    h.click('announcement-tab-skills');
    assert.equal(ui.scroll['announcement-skills'], positions.skills);
  }
});
