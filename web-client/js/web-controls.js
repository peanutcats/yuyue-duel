'use strict';

const { colors } = require('../minigame/src/ui-theme');

const skillKeys = [
  { skill: 'Q', skill2: 'E', sketch: 'U' },
  { skill: "'", skill2: ';', sketch: 'Num 4' },
];
const primary = {
  KeyQ: [0, 'skill'], KeyE: [0, 'skill2'],
  KeyV: [0, 'skill'], KeyB: [0, 'skill2'],
  KeyZ: [0, 'clear'], KeyX: [0, 'drop'], KeyC: [0, 'smash'],
};
const secondary = {
  Numpad1: [1, 'clear'], Numpad2: [1, 'drop'], Numpad3: [1, 'smash'],
};
const skills = new Set(['skill', 'skill2', 'sketch']);

function keyBinding(code, duo, spatial) {
  if (duo && spatial && code === 'Numpad0') return [1, 'jump'];
  return primary[code] || (duo ? secondary[code] : null);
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
  const playerCount = app.academy ? 0 : duo ? 2 : 1;
  for (let player = 0; player < playerCount; player++) {
    const p2 = player === 1, serving = player === server;
    const move = p2 ? spatial ? '↑↓←→' : '←→' : spatial ? 'WASD' : 'A D';
    const jump = p2 ? spatial ? 'Enter' : '↑' : duo ? spatial ? 'R' : 'W' : 'Space';
    const stroke = p2 ? ', . /' : duo ? 'F G H' : 'J K L';
    const x = 18 + (p2 ? W / 2 : 0), y = H - 31;
    const groups = [[move, '走位'], serving ? [stroke, '发球'] : [jump, '跳'], serving ? null : [stroke, '击球']].filter(Boolean);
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
    }
  }
  if (app.input.keyAim) {
    const label = '移动鼠标瞄准 · 松键释放 · Esc 取消';
    const w = ui.measure(label, 12, 750) + 22;
    ui.rect((W - w) / 2, H - 82, w, 28, '#152936f5', 7, '#d7be7e');
    ui.text(label, W / 2, H - 68, 12, colors.goldHi, 750, 'center');
  }
}

function keyboardGuide(spatial) {
  return [
    `单人用 ${spatial ? 'W A S D 四向' : 'A / D 左右'}走位，空格跳跃，J 高远、K 吊球、L 扣杀。Esc 暂停。`,
    'Q / E 释放两个技能槽。需要定向的技能可按住 Shift 再按技能键，移动鼠标瞄准，松开技能键释放，Esc 取消。二段技能再按同键，小管按 U 写生。',
    `同屏时，1 号用 ${spatial ? 'W A S D 走位、R 跳跃' : 'A / D 走位、W 跳跃'}，F / G / H 击球，Q / E 放技能。2 号用方向键${spatial ? '走位、Enter 跳跃' : '左右走位、↑ 跳跃'}，逗号 / 句号 / 斜杠击球，单引号 / 分号放技能，数字小键盘 4 写生。`,
  ];
}

function serveLabel(app, player) {
  if (player == null) return null;
  const keys = player === 1 ? [',', '.', '/'] : app.input.layout === 'duo' ? ['F', 'G', 'H'] : ['J', 'K', 'L'];
  return `${keys[0]} 长球 · ${keys[1]} 短球 · ${keys[2]} 抽球`;
}

module.exports = { keyBinding, arrangeControls, drawKeyboardHints, keyboardGuide, serveLabel };
