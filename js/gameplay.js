/* Shared match orchestration. Both browser and WeChat use these methods. */
(function (G) {
  'use strict';
  G.YY.createGameplay = function (schedule) {
    const YY = G.YY, C = YY.C, A = YY.Audio;
    const setTimeout = schedule || ((fn, ms) => G.setTimeout(fn, ms));
    const rgbOf = hex => /^#[0-9a-f]{6}$/i.test(hex)
      ? [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(',') : '255,255,255';
    return {
      updateSoundscape(dt) {
        if(!YY.Soundtrack)return;
        A.venue=this.R?.venueId;
        A.musicEnabled=this.settings.music!==false;
        this.musicDirector=this.musicDirector||YY.Soundtrack.createDirector();
        A.musicScene?.(this.musicDirector.update(this,dt));
        A.updateMusic?.(dt);
      },
      myLoadout(avoid, as) {
      const pack = (id, forced, gear = YY.Profile.gear(id)) => ({ id, gear, stats: YY.buildStats(Object.assign({ char: id }, gear)), skill: YY.skillSet(id, YY.Profile.kit(id)), look: YY.lookOf(id), forced });
      if (as && (YY.CHARS.some(c => c.id === as))) return pack(as, true);
      let id = YY.Profile.sel.char;
      if (!YY.CHARS.some(c => c.id === id) || !YY.Profile.canPlayChar(id)) id = YY.CHAR_STARTERS[0];
      return pack(id);
    },
      oppLoadout(id, mix, kit) {
      // 快速对战的对手随机携带 3 选 2 的技能组合（玩家可指定），并带上该角色的推荐器械；
      const pick = Array.isArray(kit) && kit.length === 2 ? kit : mix ? YY.rivalKit(id,this.level) : null;
      const gear = mix ? YY.recommendedGear(id) : null;
      return { id, gear, stats: YY.buildStats(Object.assign({ char: id }, gear || YY.GEAR_DEFAULT)), skill: YY.skillSet(id, pick), look: YY.lookOf(id) };
    },
      /** setup 控制对手和技能，省略时沿用上一局。rules 只覆盖本局的分制和球场模式。 */
      startAI(level, setup, rules) {
      setup = setup || this.aiSetup || null;
      this.reset();
      this.mode = 'ai';
      this.level = YY.AI_LEVELS[level] ? level : 'normal';
      this.aiSetup = setup;
      const courtMode='2d';
      const fixed = setup && YY.CHARS.some((c) => c.id === setup.opp) ? setup.opp : null;
      const base = this.myLoadout(fixed, rules?.hero);
      const run = rules?.tournament?.run;
      const mine = run?.build ? YY.CupTrial.loadout(run,base) : base;
      const pool = YY.CHARS.filter((c) => c.id !== mine.id);
      const oppId = fixed || pool[Math.floor(Math.random() * pool.length)].id;
      const opp = this.oppLoadout(oppId, true, fixed === oppId ? setup.kit : null);
      const skills = rules?.skills ?? this.settings.skills;
      const opponentName=rules?.tournament?.name || opp.look.name+' · '+(this.aiLevelName?.(this.level,courtMode) || YY.AI_LEVELS[this.level].name);
      this.match = (YY.createMatch || (o => new YY.Match(o)))({
        ...YY.matchFormat(rules?.target ?? this.settings.target), courtMode, names: ['你', opponentName], firstServer: rules?.firstServer ?? 0,titles:[YY.AIChallenge?.equipped()?.id,null],
        serveMeterFor: [...(this.serveMeterFor || []), 1],
        looks: [mine.look, opp.look], stats: [mine.stats, opp.stats], gear: [mine.gear, opp.gear], skills: skills ? [mine.skill, opp.skill] : null,
      });
      this.match.battleMeta={level:this.level,chars:[mine.id,opp.id]};
      if(rules?.tournament) this.match.tournament=rules.tournament;
      this.ais = [(YY.createAI || ((m,...args) => new YY.AI(m,...args)))(this.match, 1, this.level, opp.id)];
      YY.AIChallenge?.begin(this.match, opp.id, this.level);
      this.ctrlFor[0] = this.soloCtrl(true, skills ? mine.skill.act : null);
      this.enterGame(rules?.venue,rules?.warmup?'warmup':undefined);
      const title = YY.AIChallenge?.equipped();
      if (title) this.R.showTitleIntro(title, mine.look.name);
    },
      recordAIResult(m) { return YY.AIChallenge?.finish(m, this.mode) || null; },
      openAIChallenges(back = 'ai') { this.challengeBack = back; this.challengeLevel = this.challengeLevel || 'nightmare'; this.show('challenges'); },
      challengeAI(char, level) { this.startAI(level, { opp: char, kit: null }); },
      startPractice(drill) {
      this.reset();
      this.mode = 'practice';
      this.drill = drill;
      const mine = this.myLoadout();
      this.match = new YY.Match({ names: ['你', '发球机'], practice: true, serveMeterFor: this.serveMeterFor, looks: [mine.look, null], stats: [mine.stats, null], gear: [mine.gear, null] });
      this.practice = drill === 'tactics' ? new YY.TacticsPractice(this.match) : new YY.Practice(this.match, drill);
      this.ctrlFor[0] = this.soloCtrl(true);
      this.enterGame();
    },
      /** 训练场角色：任何角色都可试用，统一带上当前搭配的器械 */
      trainLoadout(id, trialGear) {
      const owned = YY.Profile.has('char', id), gear = trialGear ? YY.cleanGear(trialGear) : YY.Profile.gear(id); // 训练场：任何角色都可试用，带上该角色的器械搭配
      return { id, owned, gear, stats: YY.buildStats(Object.assign({ char: id }, gear)), skill: YY.skillSet(id, YY.Profile.kit(id)), look: YY.lookOf(id) };
    },
      /** 训练场：自选角色与技能，可调发球机；cfg 见 YY.TRAIN_DEFAULT */
      startTraining(cfg, preview) {
      cfg = YY.cleanTrain(cfg || this.trainCfg);
      if (!preview?.transient) this.trainCfg = cfg;
      this.reset();
      this.mode = 'practice';
      this.drill = 'train';
      const me = this.trainLoadout(cfg.char, preview?.trialGear), kit = cfg.skills ? preview?.kit ? YY.skillSet(cfg.char,preview.kit) : me.skill : null;
      const sketchCoach=kit?.passive==='suxieben';
      const partner=preview?.partner ? this.trainLoadout(preview.partner) : null;
      const sparringKit=sketchCoach?YY.skillSet('lingfeng'):null;
      this.match = (YY.createMatch || (o=>new YY.Match(o)))({
        courtMode:'2d', practice:true, serveMeterFor: this.serveMeterFor,
        names:['你',partner?.look.name || (sketchCoach?'速写陪练':'发球机')],looks:[me.look,partner?.look || (sketchCoach?YY.lookOf('lingfeng'):null)],
        stats:[me.stats,partner?.stats||null],gear:[me.gear,partner?.gear||null],skills:kit?[kit,sparringKit]:null,
      });
      this.practice = new YY.Training(this.match, cfg);
      if(partner)this.match.sparring=true;
      if(sketchCoach){
        this.match.sparring=true;
        this.ais=[YY.createAI(this.match,1,'normal','lingfeng')];
        this.practice.def.name='速写陪练';this.practice.msg='等陪练移动或挥拍时按写生，再看顶部写真';
      }
      this.ctrlFor[0] = this.soloCtrl(true, kit ? kit.act : null);
      this.enterGame();
      const tags = [cfg.freeEnergy && kit ? '无限能量' : '', cfg.freeStamina ? '无限体力' : '', me.owned ? '' : '试用角色'].filter(Boolean).join(' · ');
      this.R.showBanner('训练场 · ' + me.look.name, (kit ? YY.kitNames(kit.act) : '技能关闭') + (tags ? ' · ' + tags : ''), '#5fd4ff', 2.2);
    },
      finishTactics() { if (this.mode !== 'practice' || !this.practice?.tutorial || !this.practice.done) return; this.paused = true; this.show('tacticsComplete'); },
      attractEvent(e, m) {
      // 背景演示：只保留视觉效果
      const R = this.R;
      if (e.type === 'hit') { R.hitFx(e); if (!e.feed && m.players[e.p]?.market) R.marketHit(m.players[e.p],e); if (e.shot === 'smash') { R.shake = 0.4; R.flash = 0.08; } }
      if (e.type === 'gear') R.gearFx?.(e, m);
      if (e.type === 'serveReady') R.gearPulse=[{},{}];
      if (e.type === 'net') R.netFx(e);
      if (e.type === 'point') { R.landFx(e.x, e.inB); R.pointFx(e.winner, m, '得分！'); }
      if (e.type === 'jump') R.dust(m.players[e.p].x, 4);
    },
      courtCharId(i, m = this.match) {
        // Use the selected athlete even with skills disabled or borrowed.
        return m?.charIds?.[i] || m?.battleMeta?.chars?.[i] ||
          (this.mode === 'online' && this.onlineChars?.[i]) ||
          YY.CharacterSprites?.idOf(m?.looks?.[i]?.name);
      },
      handleEvent(e, m) {
      if(this.mode==='ai'&&m===this.match)for(const ai of this.ais||[])ai.observeSkill?.(e);
      const R = this.R;
      if(!this.isMe(e.p)&&((['skill','skillMotion','skillProc','passiveCue'].includes(e.type)&&YY.SKILLS[e.id]?.stealth)||(['step','jump','land','turn','swing'].includes(e.type)&&YY.teacherConcealed?.(m,m.players[e.p]))))return;
      const coachStroke=e.type==='hit'&&e.p===1&&this.practice?.partner?.player===m.players[1];
      const notice = !coachStroke && R.matchNotice?.(e,m,{mine:this.isMe(e.p)||this.mode==='local',practice:this.mode==='practice'});
      const P = m.players, spatial = m.courtMode === '3d', previousZ = R.effectZ;
      if (spatial) R.spatialEvent?.(e, m, notice);
      R.effectZ = spatial ? e.z ?? P[e.p]?.z ?? m.shuttle.z ?? 0 : null;
      try {
        switch (e.type) {
        case 'hit': {
          if (R.titleIntro && !e.feed) { R.titleIntro = null; R.banner = null; }
          if (e.feed) { A.hit(0.5, false, e, 1, this.isMe(e.p)); break; }
          const smash = e.shot === 'smash' || e.shot === 'halfsmash';
          const player=P[e.p];
          const contact = { ...e, charId: m.shuttle?.cloneBy === e.p ? null : this.courtCharId(e.p, m),
            hitId: e.hitId ?? m.hitCount, rally: e.rally ?? m.rally };
          A.hit(e.q, smash || e.shot === 'kill', contact, 1, this.isMe(e.p));
          if(this.mode!=='practice'&&!this.highlight?.isPlaying?.())A.crowd?.(e,m);
          const revealed=e.skill&&(this.isMe(e.p)||(!YY.SKILLS[e.skill]?.stealth&&!YY.teacherConcealed?.(m,player)));
          if(revealed)
            A.courtSkill?.(e.skill,'contact',e.p);
          const material=revealed&&R.nativeMotion?.contact?.(e,m);
          if (!spatial){
            R.hitFx(e,material);
          }
          if(player?.market)R.marketHit(player,e);
          if (revealed && YY.SKILLS[e.skill]) {
            if(!material){
              const rgb=rgbOf(YY.SKILLS[e.skill].color);
              R.burst(e.x, e.y, e.device ? 16 : 11, rgb, 5.2, 0.042);
              R.impact?.(e.x, e.y, rgb, e.big ? 1.15 : 0.72, 0.22);
              R.ring?.(e.x, e.y, rgb, e.big ? 0.42 : 0.26, e.big ? 0.62 : 0.36, false);
            }
            if (e.big || e.skill === 'haomao' || e.skill === 'diban' || e.skill === 'xuanpai') {
              R.shake = Math.max(R.shake || 0, e.big ? 1 : 0.8);
              R.kick?.(e.big ? 0.85 : 0.5, e.x, e.y);
            }
          }
          // 震动反馈按球路分级：重杀/扑球最重，发力球与平抽中等，吊、搓、放网只轻点一下
          if (this.isMe(e.p) && this.hitHaptic) this.hitHaptic(YY.hitWeight(e));
          break;
        }
        case 'skill': {
          const p = P[e.p], sk = YY.SKILLS[e.id];
          // Unknown effects must not abort the frame and stop online heartbeats.
          if (!p || !sk) break;
          if (sk.stealth && !this.isMe(e.p)) break; // 幻术类：对手看不到也听不到释放特写，只能看球
          R.characterSkill?.(e);
          if(A.courtSkill)A.courtSkill(e.id,'cast',e.p);else A.skill(e.id);
          if(m.courtMode!=='3d')R.skillCutIn(e.id, (e.p === 0) !== R.mirror);
          // 发动反馈收在选手脚下：少量贴地火花 + 地面光环，不在半空炸开挡住来球
          R.burst(p.x, p.y + 0.5, 12, rgbOf(sk.color), 3.2, 0.04);
          R.ring(p.x, 0, rgbOf(sk.color), 0.5, 0.5, true);

          break;
        }
        case 'skillMotion': R.characterSkill?.(e);
          if(A.courtSkill)A.courtSkill(e.id,'recast',e.p);
          else if(e.id==='shensuo')A.swing?.('smash');else A.skill?.(e.id);
          break;
        case 'skillFail': if(this.isMe(e.p))A.reject?.();break;
        case 'beat': A.blip?.(); break;
        case 'quake': R.shake = Math.max(R.shake || 0, 1.1); R.dust?.(e.x, 8); A.floor?.(); break;
        case 'slip': R.dust?.(P[e.p].x, 6); if(this.isMe(e.p))A.turn?.({...e,v:6}); break;
        case 'fakeHit': A.hit?.(0.6, 0.5); R.burst(e.x, e.y, 10, '159,240,255', 5, 0.03); break;
        case 'dirtyBounce': A.hit?.(0.3, false, { shot: 'block' }); R.dust?.(e.x, 3); break; // 脏数据落地乱弹
        case 'passiveCue':
          if(P[e.p]&&(this.isMe(e.p)||!YY.teacherConcealed?.(m,P[e.p])))A.courtSkill?.(e.id,'proc',e.p);
          break;
        case 'skillProc':
          if(!P[e.p])break;
          if(A.courtSkill&&YY.SKILLS[e.id]){
            if(this.isMe(e.p)||!YY.teacherConcealed?.(m,P[e.p]))A.courtSkill(e.id,'proc',e.p);
          }
          else if(e.inkBurst)A.skill?.('moyun');else A.ready?.();
          break;
        case 'blink': {
          const p = P[e.p];
          R.burst(e.from, 1, 18, '255,179,71', 5, 0.04); R.burst(e.to, 1, 22, '255,179,71', 6, 0.05);

          break;
        }
        case 'skillReady': if(this.isMe(e.p))A.ready(); break;
        case 'tacticsDone': setTimeout(() => this.finishTactics(), 1500); break;
        case 'swing': A.swing(e.btn,e.style,e.p); break;
        case 'step': A.step?.(e,this.isMe(e.p)?1:.94); break;
        case 'whiff': if(this.isMe(e.p))A.whiff?.(); break;
        case 'net': A.net(e); R.netFx(e); break;
        case 'gear': { // 器械特性：特效人人可见，文字只提示自己（关键时刻）
          R.gearFx?.(e, m);
          break;
        }
        case 'jump': A.jump(this.isMe(e.p)); R.dust(P[e.p].x, 5); break;
        case 'land': A.land?.(this.isMe(e.p)); R.dust(P[e.p].x, 3); break;
        case 'tired': if(this.isMe(e.p)&&e.low)A.tired?.(e.p); break;
        case 'turn': A.turn?.(e,this.isMe(e.p));R.skid?.(P[e.p], e.v); break;
        case 'read': break;
        case 'serveReady': R.trail = []; R.lastWinner = -1; R.gearPulse=[{},{}]; break;
        case 'point': {
          if (m.winner >= 0) this.recordAIResult(m);
          A.floor();
          R.landFx(e.x, e.inB);
          const meWon = this.isMe(e.winner) && this.mode !== 'local';
          A.point?.(meWon || this.mode === 'local');
          const name = this.playerName(e.winner, m);
          let title;
          if (this.mode === 'local') title = name + ' 得分';
          else title = meWon ? '得分！' : '失分';
          if(this.mode!=='practice'&&!this.highlight?.isPlaying?.()){
            if(A.crowd)A.crowd(e,m);
            else if(e.rally>=6||m.phase==='over')A.cheer(e.kind==='winner'&&(meWon||this.mode==='local'));
          }
          let sub = e.reason;
          if (e.pressureEnergy > 0) sub += ' · 施压 +' + e.pressureEnergy + ' 能';
          if (e.pts > 1) sub += ' · 期权 ×' + e.pts;
          if (e.rally >= 8) sub += ' · ' + e.rally + ' 拍回合';
          if (e.banner) sub += ' · ' + e.banner;
          R.showBanner(title, sub, R.lookOf(m, e.winner).shirt, 1.7);
          R.pointFx(e.winner, m, this.mode === 'local' ? name + ' 得分' : meWon ? '漂亮！' : name + ' 得分');
          break;
        }
        case 'pland': A.floor(); R.landFx(e.x, e.inB); break;
        case 'pres': if (e.ok) A.success?.(); break;
        case 'over': {
          this.recordAIResult(m);
          A.whistle();
          const meWin = this.mode === 'local' || this.isMe(e.winner);
          R.victoryFx(e.winner, m, this.mode === 'local' ? this.playerName(e.winner, m) + ' 获胜' : meWin ? '胜利！' : this.playerName(e.winner, m) + ' 获胜');
          setTimeout(() => this.showResult(m), 1200);
          break;
        }
      } } finally { R.effectZ = previousZ; }
    },
      tip(me, op) {
      if (!me) return '';
      if (me.errors >= 4 && me.errors > me.winners) return '提示：失误偏多。不急着扣杀，先用高远球把对手压到后场，等机会出现。';
      if (me.smash === 0) return '提示：对手挑出高球时，先起跳（W/跳）再按扣杀，能打出最有威胁的进攻。';
      if (me.smash > 0 && me.smashWin / me.smash < 0.3) return '提示：扣杀容易被接回。先吊网前把对手调上来，再扣他身后的空当。';
      if (op.smashWin >= 3) return '提示：被扣杀得分较多。回球后及时回到中场，少打半高不远的球。';
      if (me.perfect < me.hits * 0.25) return '提示：提前移动到落点，挥拍时机再晚一点点，可以打出更多“完美”击球。';
      return '提示：试试“高远 → 吊球 → 扣杀”的组合，主动调动对手制造空当。';
    },
    };
  };
})(typeof GameGlobal !== 'undefined' ? GameGlobal : typeof window !== 'undefined' ? window : globalThis);
