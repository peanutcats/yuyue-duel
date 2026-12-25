'use strict';

const { colors } = require('../minigame/src/ui-theme');

const skillKeys = [
  { skill: 'I', skill2: 'O', sketch: 'U' },
  { skill: "'", skill2: ';', sketch: 'Num 4' },
];
const primary = {
  KeyV: [0, 'skill'], KeyB: [0, 'skill2'],
  KeyZ: [0, 'clear'], KeyX: [0, 'drop'], KeyC: [0, 'smash'],
};
const secondary = {
  Numpad1: [1, 'clear'], Numpad2: [1, 'drop'], Numpad3: [1, 'smash'],
};
const skills = new Set(['skill', 'skill2', 'sketch']);
const aimKeys = { KeyW: [0, 1], KeyA: [-1, 0], KeyS: [0, -1], KeyD: [1, 0] };
const arrowAimKeys = { ArrowUp: [0, 1], ArrowLeft: [-1, 0], ArrowDown: [0, -1], ArrowRight: [1, 0] };

function keyBinding(code, duo, spatial) {
  if (duo && spatial && code === 'Numpad0') return [1, 'jump'];
  return primary[code] || (duo ? secondary[code] : null);
}

function keyAimDirection(code, duo) {
  const arrows = arrowAimKeys[code], axes = arrows || aimKeys[code];
  if (!axes) return;
  const [x, y] = axes;
  return { player: arrows && duo ? 1 : 0, x, y };
}

function arrangeControls(ui, controls) {
  if (!ui.P.web.usesKeyboard() || ui.app.academy) return controls;
  const duo = ui.app.input.layout === 'duo';
  const right = player => (duo ? ui.W * (player + 1) / 2 : ui.W) - 20;
  const buttons = controls.filter(button => skills.has(button.action));
  // Reserve slots even when only one skill is equipped so upgrades and recasts
  // retain the same position and key hint for the duration of a match.
  const offset = { skill2: 22, skill: 76, sketch: 130 };
  return buttons.map(button => ({
    ...button, x: right(button.player) - offset[button.action], y: ui.H - 51,
    r: 20, hitR: 26, keyHint: skillKeys[button.player][button.action],
  }));
}

function keyBadge(ui, key, x, y) {
  const w = Math.max(18, ui.measure(key, 10, 800) + 11);
  ui.rect(x, y - 8, w, 16, '#182a38', 4, '#70888b');
  ui.text(key, x + w / 2, y, 10, colors.goldHi, 800, 'center');
  return w;
}

function drawKeyboardHints(ui, controls, server) {
  if (!ui.P.web.usesKeyboard()) return;
  const { app, H, W } = ui;
  const duo = app.input.layout === 'duo';
  const spatial = app.input.ctrls[0]?.court3D;
  const match = app.isOnline() ? app.view : app.match;
  for (const b of controls) {
    if (!b.keyHint) continue;
    const w = Math.max(18, ui.measure(b.keyHint, 10, 800) + 11);
    keyBadge(ui, b.keyHint, b.x - w / 2, b.y + 33);
  }
  const playerCount = duo ? 2 : 1;
  for (let player = 0; player < playerCount; player++) {
    const p2 = player === 1, serving = player === server;
    const aiming = app.input.keyboardAims.get(player)?.aiming;
    if (app.academy && !aiming) continue;
    const x = 18 + (p2 ? W / 2 : 0), y = H - 31;
    if (aiming) {
      const label = `${p2 ? '方向键' : 'WASD'} 瞄准 · 松键释放 · Esc 取消`;
      const width = ui.measure(label, 11, 750) + 18;
      const left = app.academy ? (W - width) / 2 : x;
      ui.rect(left, y - 13, width, 26, '#152936f5', 7, '#d7be7e');
      ui.text(label, left + 9, y, 11, colors.goldHi, 750);
    } else {
      const move = p2 ? spatial ? '↑↓←→' : '←→' : spatial ? 'WASD' : 'A D';
      const jump = p2 ? spatial ? 'Enter' : '↑' : duo ? spatial ? 'R' : 'W' : 'Space';
      const stroke = p2 ? ', . /' : duo ? 'F G H' : 'J K L';
      const hasCupCards = !p2 && !duo && !!match?.cupRules?.powers?.available?.().length;
      const groups = serving ? [[move, '走位'], [stroke, '发球']] : [[move, '走位'], [jump, '跳'], [stroke, '击球']];
      if (hasCupCards) groups.push(['Q / E', '试炼卡']);
      const cells = groups.map(([key, label]) => ({
        key, label, w: Math.max(18, ui.measure(key, 10, 800) + 11) + ui.measure(label, 11, 650) + 11,
      }));
      const width = cells.reduce((total, cell) => total + cell.w, 10);
      ui.rect(x, y - 13, width, 26, '#101e2ce8', 7, '#6b829355');
      let left = x + 6;
      for (const cell of cells) {
        const keyWidth = keyBadge(ui, cell.key, left, y);
        ui.text(cell.label, left + keyWidth + 4, y, 11, colors.text, 650);
        left += cell.w;
      }
    }
    const skillButtons = controls.filter(b => b.player === player && b.keyHint);
    const actor = match?.players[app.isOnline() ? app.playerIndex : player];
    if (actor && skillButtons.some(b => b.action !== 'sketch')) {
      const right = (duo ? W * (player + 1) / 2 : W) - 20;
      const energy = Math.floor(actor.energy || 0), caption = '能量 ' + energy;
      const passive = ['suxieben', 'biaochi'].includes(actor.passive) ? null : ui.YY.skillPassiveState(match, actor);
      const detail = passive ? passive.label + ' ' + passive.value + (passive.max ? '/' + passive.max : '') : '';
      const detailWidth = detail ? ui.measure(detail, 10, 650) + 10 : 0;
      const captionWidth = ui.measure(caption, 10, 700) + 12;
      const x = Math.min(right - captionWidth - detailWidth - 24, ...skillButtons.map(b => b.x - b.r));
      ui.rect(x, H - 98, right - x, 17, '#142331ee', 4);
      ui.text(caption, x + 5, H - 89, 10, colors.goldHi, 700);
      const barX = x + captionWidth;
      ui.bar(barX, H - 91, right - barX - detailWidth - 5, 3, energy / 100, colors.gold);
      if (detail) ui.text(detail, right - 5, H - 89, 10, colors.sub, 650, 'right');
      if (!aiming && skillButtons.some(b => b.aim && !b.tangentRelease)) {
        ui.text('长按技能键瞄准', right, H - 109, 11, colors.sub, 650, 'right');
      }
    }
  }
}

function keyboardGuide(spatial) {
  const { skill, skill2 } = skillKeys[0];
  const slots = `${skill} / ${skill2}`;
  return [
    `单人用 ${spatial ? 'W A S D 四向' : 'A / D 左右'}走位，空格（或 W）跳跃，J 高远、K 吊球、L 扣杀。Esc 暂停比赛或返回上一页。`,
    `${slots} 轻按快放。长按定向技能键后用 W A S D 调整落点或方向，松开技能键释放，Esc 取消。二段技能再按同键，小管按 U 写生。`,
    `羽冠试炼中，按 Q 释放当前主动卡，按 E 切换下一张主动卡。浏览角色与皮肤时可用 ← / → 切换，鼠标滚轮可滚动长列表。`,
    `同屏时，1 号用 ${spatial ? 'W A S D 走位、R 跳跃' : 'A / D 走位、W 跳跃'}，F / G / H 击球，${slots} 放技能。2 号用方向键${spatial ? '走位、Enter 跳跃' : '左右走位、↑ 跳跃'}，逗号 / 句号 / 斜杠击球，单引号 / 分号放技能，长按技能键时用方向键瞄准，小键盘 4 写生。`,
  ];
}

function serveLabel(app, player) {
  if (player == null) return null;
  const keys = player === 1 ? [',', '.', '/'] : app.input.layout === 'duo' ? ['F', 'G', 'H'] : ['J', 'K', 'L'];
  return `${keys[0]} 长球 · ${keys[1]} 短球 · ${keys[2]} 抽球`;
}

module.exports = { keyBinding, keyAimDirection, arrangeControls, drawKeyboardHints, keyboardGuide, serveLabel };
