/* Original court suite. Only metadata and scene direction run on the device;
 * composition, synthesis and mastering live in tools/compose-score.js. */
(function(G) {
  'use strict';
  const RATE = 44100, REVISION = 'feather-lines-4';
  // Tempo is quarter notes per minute, including the compound metres.
  // id, title, bpm, tonic, mode, arrangement, bars, package, gain, metre
  const rows = [
    ['menu', '先约一场', 112, 62, 'major', 'city-pop', 32, 0, .265],
    ['practice', '鞋带系好了吗', 86, 60, 'major', 'swing-trio', 24, 0, .25],
    ['arena', '灯亮的那一秒', 126, 60, 'mixolydian', 'stadium-funk', 32, 0, .27],
    ['sunset', '天台寄来的明信片', 102, 65, 'major', 'bossa', 32, 1, .255],
    ['neon', '萤火接力', 120, 57, 'dorian', 'night-house', 32, 1, .26],
    ['bamboo', '风穿竹隙', 104, 62, 'major', 'bamboo-duet', 32, 1, .255],
    ['harbor', '帆影过蓝湾', 110, 60, 'major', 'calypso', 32, 2, .293],
    ['aurora', '雪线以北', 78, 59, 'lydian', 'polar-ambient', 24, 2, .22],
    ['clutch', '一线之隔', 148, 62, 'minor', 'string-pulse', 24, 2, .27],
    ['victory', '把奖杯举高', 132, 65, 'major', 'brass-parade', 20, 3, .26],
    ['defeat', '等下一班风', 82, 57, 'minor', 'cello-waltz', 24, 3, .19, '3/4'],
    ['pause', '长椅上的水瓶', 70, 63, 'major', 'rubato-harp', 16, 3, .18],
    ['rally', '拍与拍之间', 156, 64, 'dorian', 'breakbeat', 24, 4, .265],
    ['prep', '迎面而来', 116, 59, 'minor', 'garage-rock', 24, 0, .24],
    ['team', '试一把新球拍', 99, 60, 'dorian', 'neo-soul', 24, 1, .235],
    ['online', '另一端的灯', 124, 61, 'major', 'two-step', 24, 2, .225],
    ['tournament', '列队入场', 108, 60, 'minor', 'procession', 32, 3, .25, '6/8'],
    ['trial', '九关山海', 128, 57, 'minor', 'war-drums', 24, 3, .25],
  ];
  const TRACKS = Object.fromEntries(rows.map(([id,title,bpm,key,mode,ensemble,bars,pack,gain,meter='4/4']) => {
    const root = 'court-score-' + pack, beats = meter==='4/4' ? 4 : 3;
    return [id, { id,title,bpm,key,mode,ensemble,bars,root,gain,meter,beats,duration:bars*beats*60/bpm,
      src:root+'/bgm-'+id+'.mp3', format:'mp3', sampleRate:RATE, channels:2 }];
  }));
  // Related subpages share a piece so browsing a panel doesn't restart the music.
  const pages = {};
  for(const [theme, screens] of Object.entries({
    prep:['battle','ai','duo','challenges'],
    team:['team','gear','collection','forge'],
    practice:['practice','drills','academy','courtGuide','controlsGuide'],
    online:['friend','join','lobby','matching','matchmaking','bookings','bookingCreate'],
    tournament:['tournament','cupBoard','cupCabinet','leaderboard'],
    trial:['cupBuild','cupStarterSkill','cupCodex'],
  })) for(const screen of screens) pages[screen]=theme;
  const matchOf = app => app.isOnline?.() ? app.view : app.match;
  function scene(app) {
    const m = matchOf(app);
    if (app.screen === 'result') {
      const won = typeof app.result?.won === 'boolean' ? app.result.won : app.mode === 'local' || m?.winner === (app.mode === 'guest' ? 1 : app.playerIndex || 0);
      return won ? 'victory' : 'defeat';
    }
    if (app.screen === 'academyComplete') return 'victory';
    if (app.paused && app.mode !== 'attract') return 'pause';
    if (app.mode === 'practice' && !app.screen) return 'practice';
    if ((app.screen === 'tournament' || app.screen === 'cupBoard') && app.activeCupFormat?.() === 'trial') return 'trial';
    if (app.screen === 'matchSettings') return pages[app.matchSettingsBack] || 'prep';
    if (app.screen || app.mode === 'attract') return pages[app.screen] || 'menu';
    if (m && m.phase !== 'over' && Math.max(...(m.score || [0,0])) >= (m.opt?.target || 7)-1) return 'clutch';
    if (m?.phase === 'rally' && m.rally >= 10) return 'rally';
    return TRACKS[app.R?.venueId] ? app.R.venueId : 'arena';
  }
  // Hysteresis belongs to the listening session, never the deterministic match.
  function createDirector() {
    let current = null, elapsed = 0, quiet = 0, match;
    return { update(app, dt = 0) {
      const next = scene(app), m = matchOf(app), step = Math.min(.25, Math.max(0, Number.isFinite(dt) ? dt : 0));
      elapsed += step;
      if (m !== match) { match = m; current = null; elapsed = quiet = 0; }
      const inCourt = !app.screen && !app.paused && !['practice','attract'].includes(app.mode);
      if (current === 'rally' && next !== 'rally' && next !== 'clutch' && inCourt) {
        quiet += step;
        if (elapsed < 8 || quiet < 3) return current;
      } else quiet = 0;
      if (next !== current) { current = next; elapsed = quiet = 0; }
      return current;
    } };
  }
  const api = { RATE, REVISION, TRACKS, scene, createDirector };
  if (G.YY) G.YY.Soundtrack = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
