/* 键帽和比赛内速查都读取实际输入映射。 */
(function (G) {
  'use strict';
  const Y = G.YY, A = G.App, $ = id => document.getElementById(id);
  const help = $('scr-help');
  const mapFor = (court, player = 'solo') => (court === '3d' ? Y.COURT_KEYMAPS : Y.KEYMAPS)[player];
  const key = (map, action) => Y.keyName(map[action][0]);
  const captions = { clear: '高远', drop: '吊球', smash: '扣杀' };
  const strokes = map => Object.keys(captions).map(action => key(map, action) + ' ' + captions[action]).join(' · ');
  Y.keyboardServe = (court, player) => {
    const map = mapFor(court, player);
    return key(map, 'clear') + ' 发长球 · ' + key(map, 'drop') + ' 发短球';
  };
  Y.quickKeyboard = (court, duo = false) => {
    const map = mapFor(court);
    if (duo) return ['p1', 'p2'].map((side, i) => {
      const player = mapFor(court, side), shots = Object.keys(captions).map(action => key(player, action)).join('／');
      return 'P' + (i + 1) + ' ' + shots + ' 击球 · ' + key(player, 'jump') + ' 起跳';
    }).join('　|　');
    return (court === '3d' ? 'WASD' : 'A／D') + ' 移动 · ' + key(map, 'jump') + ' 起跳 · ' + strokes(map) + ' · Esc 暂停';
  };

  let device = 'keyboard', court = '2d', players = 'solo', back = 'menu';
  const caps = codes => codes.map(code => `<kbd>${Y.keyName(code)}</kbd>`).join('');
  const keys = codes => codes?.length ? codes.map(code => caps([code])).join('<span class="key-or">或</span>') : '<span class="no-keys">—</span>';
  const pair = (one, two) => caps([one[0], two[0]]) + (one[1] && two[1] ? '<span class="key-or">或</span>' + caps([one[1], two[1]]) : '');
  const row = (action, ...cells) => `<tr><th scope="row">${action}</th>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`;
  function keyboard() {
    const solo = players === 'solo', spatial = court === '3d';
    const maps = solo ? [mapFor(court)] : [mapFor(court, 'p1'), mapFor(court, 'p2')];
    const rows = (title, f) => row(title, ...maps.map(f));
    return `<div class="control-guide-table"><table aria-label="${spatial ? '3D' : '2D'} ${solo ? '单人' : '同屏双人'}键位">
      <thead><tr><th scope="col">操作</th>${solo ? '<th scope="col">按键</th>' : '<th scope="col">P1 红方</th><th scope="col">P2 蓝方</th>'}</tr></thead>
      <tbody>${rows(spatial ? '横向移动 · 按住' : '左右移动 · 按住', m => pair(m.left, m.right))}
      ${spatial ? rows('前进／后退 · 按住', m => pair(m.forward, m.back)) : ''}
      ${rows('起跳', m => keys(m.jump))}
      ${rows('高远球／长发球', m => keys(m.clear))}
      ${rows('吊球／短发球', m => keys(m.drop))}
      ${rows('扣杀', m => keys(m.smash))}
      ${solo ? rows('主动技能一／二', m => pair(m.skill, m.skill2)) + rows('小管 · 写生', m => keys(m.sketch)) : ''}
      ${row('暂停／继续', keys(Y.PAUSE_KEYS), ...(solo ? [] : ['两位玩家共用']))}</tbody>
    </table></div>`;
  }
  function touch() {
    return court === '3d'
      ? `<div class="touch-controls-guide"><h3>左手走位，右手出拍</h3><p>推左侧摇杆前后走位、左右换线。点「跳」起跳，再点「扣杀」从高点下压。</p><p>右侧「高远」「吊球」「扣杀」可以点按。支持划动的模式下，按住击球键朝目标划动，松手出拍。单人对战另外显示已携带的技能键。</p></div>`
      : `<div class="touch-controls-guide"><h3>左手方向键，右手击球</h3><p>按住「←」或「→」走位，松开停止。可用另一根手指同时点「跳」「高远」「吊球」或「扣杀」。</p><p>单人对战可用学会的角色技能。支持瞄准的技能可按住拖向目标，再松手释放。同屏模式在两侧各显示一套方向和击球键。</p></div>`;
  }
  function tips() {
    const keyboard = device === 'keyboard', solo = players === 'solo', spatial = court === '3d';
    const play = keyboard && solo ? '<kbd>空格</kbd>起跳，在高点按 <kbd>L</kbd> 扣杀。' : '先起跳，再在高点扣杀。';
    const aim = keyboard && solo
      ? (spatial ? '单机可按住 <kbd>Shift</kbd> 加方向，再按击球键。<kbd>A</kbd>／<kbd>D</kbd> 选择左右边线，<kbd>W</kbd>／<kbd>S</kbd> 调整前后落点。'
        : '单机按住 <kbd>Shift</kbd> + <kbd>W</kbd> 再击球可打深，<kbd>Shift</kbd> + <kbd>S</kbd> 可收短。瞄准星门等技能时，按住 <kbd>Shift</kbd> 加方向，再按对应技能键。')
      : '';
    const lines = [
      ['先发进界', '发球时看头顶指针，进入绿区后按吊球键发短球，按高远键发长球。'],
      ['等球到肩前', '先向预计落点移动。球降到身前时稍早一点出拍。高远压后场，吊球放网前。' + play],
      spatial ? ['选线', '按着左右方向触球时打斜线，松开左右方向打直线。' + aim] : ['控制深浅', '向网移动时适合快压，想打高点，先移动到球的后方。' + aim],
    ];
    if (keyboard && solo) lines.push(['用好技能', '<kbd>I</kbd> 和 <kbd>O</kbd> 对应赛前装配的两个技能。能量和条件满足时即可使用。带「再按」提示的技能，可按原键触发后续动作。']);
    return lines.map(([title, text]) => `<section><h3>${title}</h3><p>${text}</p></section>`).join('');
  }
  function render() {
    for (const [kind, value] of Object.entries({ device, court, players })) {
      help.querySelectorAll(`[data-help-${kind}]`).forEach(el => el.setAttribute('aria-pressed', String(el.dataset['help' + kind[0].toUpperCase() + kind.slice(1)] === value)));
    }
    $('helpPlayers').classList.toggle('hidden', device === 'touch');
    $('helpBindings').innerHTML = device === 'touch' ? touch() : keyboard();
    $('helpTips').innerHTML = tips();
  }

  const show = A.show;
  A.show = function (screen) {
    const from = this.screen;
    if (screen === 'help' && from !== 'help' && !(from === 'academy' && this.academyBack === 'help')) {
      back = from || 'menu';
      device = Y.isTouch() ? 'touch' : 'keyboard';
      court = Y.cleanCourtMode(this.inGame() ? this.match?.courtMode ?? this.view?.courtMode : this.settings.courtMode);
      players = this.mode === 'local' ? 'duo' : 'solo';
      render();
    }
    if (screen === 'help') $('helpAcademy').classList.toggle('hidden', this.inGame() || back === 'academy');
    show.call(this, screen);
  };
  help.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.helpDevice) device = button.dataset.helpDevice;
    else if (button.dataset.helpCourt) court = button.dataset.helpCourt;
    else if (button.dataset.helpPlayers) players = button.dataset.helpPlayers;
    else return;
    render();
  });
  $('helpBack').onclick = () => A.show(back);
  document.addEventListener('keydown', e => {
    if (e.code !== 'Escape' || A.screen !== 'help') return;
    e.preventDefault();
    $('helpBack').click();
  });
})(window);
