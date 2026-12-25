'use strict';
const portraitGear = require('./portrait-gear');
const REPLAY_TRIM = '#3f596b', REPLAY_FRAME = '#0c1927', REPLAY_PAPER = '#142638';

/* 赛前选择与研习页：浏览保存在草稿中，确认后才提交。 */
module.exports = function (UI, C, PAD) {
  const P = UI.prototype;
  P.trialBadge = function(x,y) {
    this.rect(x,y,26,14,C.cyan,4);
    this.text('限免',x+13,y+7.5,9,C.ink,850,'center');
  };
  P.modalBase = function () {
    this.buttons = []; this.regions = [];
    this.inkBackdrop('page');
    this.buttons.push({id:'modal-block',x:0,y:0,w:this.W,h:this.H,onClick:()=>{}});
  };
  P.promptUnlockCharacter = function (id, opt = {}) {
    const Y = this.YY, p = Y.Profile, st = p.charStatus(id), name = Y.charName(id);
    if (st.open) { opt.onUnlocked?.(id); return; }
    if (st.source === 'cup') {
      if (opt.inRoom) { this.P.toast('锦标赛限定 · ' + (st.progressText || st.text)); return; }
      this.openDialog({
        title: '锦标赛限定 · ' + name,
        body: `达成成就「${st.title}」后永久解锁：${st.progressText}。解锁后全部模式通用。`,
        bodyHeight: 64,
        icon: 'star',
        action: this.app.screen === 'tournament' ? '知道了' : '前往锦标赛',
        cancel: '返回',
        submit: () => {
          if (this.app.screen !== 'tournament') {
            this.characterPicker = null;
            this.galleryPanel = null;
            this.app.openTournament();
          }
        },
      });
      return;
    }
    if (st.source === 'marks') {
      if (st.canAfford) {
        this.openDialog({
          title: '羽印兑换 · ' + name,
          body: `消耗 ${st.price} 羽印永久解锁「${name}」（当前 ${st.marks} 羽印，兑换后剩 ${st.marks - st.price}）。`,
          bodyHeight: 60,
          icon: 'star',
          action: `兑换 (${st.price} 羽印)`,
          cancel: '再想想',
          submit: () => {
            const res = p.buyChar(id);
            if (!res.ok) return this.P.toast(res.reason==='trial'?'限免期间可直接出战':'羽印不足，无法兑换');
            Y.Audio.menu('reward');
            this.app.telemetry?.event('marks_spend',{source:'character',id,marks:res.price,balance:res.marks});
            this.P.toast(`已解锁 ${name}！剩余 ${res.marks} 羽印`);
            this.openCharCelebration?.(id, {
              sourceText: `${res.price} 羽印兑换 · 永久解锁`,
              onClose: () => opt.onUnlocked?.(id),
            });
            if (!this.openCharCelebration) opt.onUnlocked?.(id);
            this.app.requestDraw();
          },
        });
      } else {
        const need = Math.max(0, st.price - st.marks);
        this.openDialog({
          title: `羽印不足 · 还差 ${need} 羽印`,
          body: `解锁「${name}」需 ${st.price} 羽印（当前 ${st.marks}），可通过每日福利或锦标赛获取。`,
          bodyHeight: 60,
          icon: 'lock',
          action: opt.inRoom ? '知道了' : '去每日福利',
          cancel: '关闭',
          submit: () => {
            if (!opt.inRoom) {
              this.characterPicker = null;
              this.galleryPanel = null;
              this.openRetention();
            }
          },
        });
      }
    }
  };
  P.openCharacterPicker = function (opt) {
    this.characterPicker = {...opt, initial:opt.value, value:opt.value, filter:'全部', screen:this.app.screen};
    this.scroll['character-grid'] = 0;
    this.app.requestDraw();
  };
  P.chooseBattleCharacter = function (seat) {
    const a=this.app, opp=seat==='opponent';
    this.openCharacterPicker({title:opp?'选择电脑对手':'选择你的出战角色',value:opp?a.quick.opp:a.myChar(),allowRandom:opp,exclude:opp?a.myChar():null,requireOwned:!opp,onConfirm:id=>{
      if(opp){a.quick.opp=id;a.quick.kit=null;}else{this.YY.Profile.choose('char',id);a.quickFix();}
      a.saveQuick();
    }});
  };
  P.chooseRoomCharacter = function () {
    const a=this.app, me=a.roomState?.players[a.net.player]; if(!me)return;
    if(!this.roomSelectionAvailable())return;
    if(me.ready)a.roomReady();
    this.openCharacterPicker({title:'更换出战角色',room:true,requireOwned:true,value:me.char,onConfirm:id=>{
      if(this.roomSelectionAvailable()){this.YY.Profile.choose('char',id);a.roomSetCharacter(id);}
    }});
  };
  P.characterPickerPanel = function () {
    if(this.characterPicker.room)return this.roomCharacterPickerPanel();
    const p=this.characterPicker,Y=this.YY,W=this.W,H=this.H,g=this.g;
    const enforce=!!(p.requireOwned||p.goal);
    const statusOf=id=>id==='random'?{open:true}:p.goal?p.goal(id):Y.Profile.charStatus(id);
    const marks=Y.Profile.d?.tournament?.progress?.marks||0;
    const sub=p.subtitle||(enforce?`已解锁 ${Y.Profile.ownedChars().length} / ${Y.CHARS.length}  ·  ${marks} 羽印`:'');
    this.modalBase();
    this.header(p.title,sub,()=>{this.characterPicker=null;});
    const left=Math.round((W-2*PAD)*.59),dx=PAD+left+16,dw=W-PAD-dx;
    const filters=['全部','强攻','控场','灵动','技巧'];
    this.seg('roster-filter',PAD,64,left,34,filters.map(v=>[v,v]),p.filter,v=>{p.filter=v;this.scroll['character-grid']=0;},{size:12});
    const baseIds=p.ids||(enforce?Y.characterOrder():Y.CHARS.map(c=>c.id));
    let ids=baseIds.filter(id=>id!==p.exclude&&(p.filter==='全部'||Y.characterRole(id)===p.filter));
    if(p.allowRandom&&p.filter==='全部')ids.unshift('random');
    const cols=Math.max(4,Math.min(6,Math.floor(left/84))),gap=8,cw=(left-(cols-1)*gap)/cols,ch=70,top=108,bottom=H-76;
    this.scrollArea('character-grid',PAD,top,left,bottom-top,Math.ceil(ids.length/cols)*(ch+gap)-gap,yy=>ids.forEach((id,i)=>{
      const x=PAD+i%cols*(cw+gap),y=yy+Math.floor(i/cols)*(ch+gap),sel=id===p.value,lk=id==='random'?null:Y.lookOf(id);
      if(y+ch<top||y>bottom)return;
      const st=enforce?statusOf(id):{open:true};
      this.button('roster-'+id,'',x,y,cw,ch,()=>{
        p.value=id;this.scroll['character-detail']=0;
        if(this.P.web&&id!=='random'&&Y.CharacterSprites)Y.CharacterSprites.load(this.skinArtId(id),['portrait','idle','expression'],'high');
      },{selected:sel,radius:12});
      if(lk)this.roundPortrait(id,x+cw/2,y+26,18,sel?C.gold:lk.shirt,1.5);
      else {this.circle(x+cw/2,y+26,18,'#335c79',C.cyan);this.text('?',x+cw/2,y+26,23,C.cyan,800,'center');}
      this.text(lk?Y.charName(id):'随机对手',x+cw/2,y+56,12,sel?C.gold:C.text,700,'center',cw-8);
      if(st.source==='trial')this.trialBadge(x+4,y+4);
      if(!st.open){
        this.rect(x+1,y+1,cw-2,ch-2,'rgba(9,18,31,.52)',11);
        this.icon('lock',x+11,y+11,11,st.source==='cup'?C.cyan:st.canAfford?C.goldHi:C.sub);
        const tag=st.source==='cup'?'赛':st.price?String(st.price):'';
        if(tag){
          const tw=st.source==='cup'?18:26;
          this.rect(x+cw-tw-4,y+4,tw,14,st.source==='cup'?'rgba(45,142,179,.85)':st.canAfford?'rgba(218,170,66,.92)':'rgba(26,45,66,.92)',4);
          this.text(tag,x+cw-tw/2-4,y+11.5,8.5,st.canAfford?C.ink:st.source==='cup'?'#e7fbff':C.gold,800,'center');
        }
      }
      if(sel){this.circle(x+cw-11,y+11,7,C.gold);this.icon('check',x+cw-11,y+11,8,C.ink);}
      if(id===p.initial)this.rect(x+8,y+ch-4,cw-16,2,C.green,1);
    }));
    this.card(dx,64,dw,H-140,{glow:this.alpha(C.cyan,.12),stroke:'rgba(180,181,137,.25)',radius:18});
    const curSt=enforce?statusOf(p.value):{open:true};
    if(p.value==='random'){
      this.circle(dx+dw/2,116,30,'#335c79',C.cyan);this.text('?',dx+dw/2,116,36,C.cyan,800,'center');
      this.text('随机对手',dx+dw/2,168,21,C.text,800,'center');
      this.wrap('每局抽取一位不同于你的角色，技能从三个主动中随机携带两个。',dx+18,204,dw-36,14,C.sub,22);
    }else{
      const c=Y.char(p.value),kit=p.showLoadout===false ? [] : Y.Profile.kit(c.id);
      this.text(Y.charName(c.id),dx+16,87,22,C.text,900,'left',dw-32);
      if(c.passive==='jihui')this.button('roster-forms','形态图鉴',dx+dw-92,71,80,32,()=>this.openMarketForms(p.skillMode),{size:12,icon:'book',radius:9});
      this.chip(Y.characterRole(c.id),dx+16,115,C.gold,{size:10.5,h:20});
      if(enforce&&!curSt.open){
        const badge=curSt.source==='cup'?'锦标赛限定':`${curSt.price} 羽印`;
        this.chip(badge,dx+72,115,curSt.source==='cup'?C.cyan:curSt.canAfford?C.goldHi:C.sub,{size:10,h:20});
      }
      this.galleryFigure(c.id,dx+38,103,dw-56,H-240);
      if(enforce&&curSt.text){
        const hintCol=!curSt.open?(curSt.source==='cup'?C.cyan:curSt.canAfford?C.goldHi:C.sub):C.goldHi;
        this.text(curSt.text,dx+dw/2,H-128,11.5,hintCol,750,'center',dw-16);
      }
      const keys=[c.passive,...c.acts],size=Math.min(34,(dw-44)/4),step=(dw-32)/4,yy=H-117;
      keys.forEach((id,i)=>{
        const sk=Y.SKILLS[id],xx=dx+16+i*step+step/2,on=kit.includes(id);
        this.circle(xx,yy+size/2,size/2,'#1e354e',on?C.gold:C.line,on?1.5:1);
        this.icon(id,xx,yy+size/2,size*.7,sk.color);
        if(on)this.circle(xx+size/2-2,yy+3,3,C.gold);
        this.buttons.push({id:'roster-skill-'+id,x:xx-size/2,y:yy,w:size,h:size,onClick:()=>this.openSkillInfo(id,p.skillMode)});
      });
    }

    this.button('roster-cancel','取消',dx,H-62,Math.min(84,dw*.3),46,()=>{this.characterPicker=null;},{size:14});
    const cb=dx+Math.min(84,dw*.3)+8;
    const locked=enforce&&!curSt.open;
    const canBuy=locked&&curSt.source==='marks';
    const label=canBuy?`${curSt.price} 羽印解锁`:locked?'锦标赛成就解锁':p.value==='random'?'确认随机':'确认 · '+Y.charName(p.value);
    this.button('roster-confirm',label,cb,H-62,W-PAD-cb,46,()=>{
      if(canBuy){
        const targetId=p.value;
        this.promptUnlockCharacter(targetId,{onUnlocked:id=>{
          const current=this.characterPicker;
          if(current){this.characterPicker=null;current.onConfirm(id);}
        }});
        return;
      }
      const current=this.characterPicker;this.characterPicker=null;current.onConfirm(current.value);
    },{primary:!locked||curSt.canAfford,disabled:locked&&!canBuy,icon:canBuy?(curSt.canAfford?'star':'lock'):locked?'lock':'check',size:15});
  };

  // 房间选择保留四周的准备页，遮罩隔离底层触控，取消只丢弃草稿。
  P.roomPickerShell = function (title, subtitle, closeId, close, actionWidth = 0) {
    this.buttons=[];this.regions=[];
    const x=PAD+12,y=Math.max(48,this.capB),w=this.W-2*x,h=this.H-y-16;
    this.rect(-this.originX/this.scale,-this.originY/this.scale,this.v.W/this.scale,this.v.H/this.scale,'rgba(4,10,19,.78)',0);
    this.buttons.push({id:'modal-block',x:0,y:0,w:this.W,h:this.H,onClick:()=>{}});
    this.card(x,y,w,h,{radius:18,stroke:this.alpha(C.gold,.55),top:'#29455e',bottom:'#13253b'});
    this.button(closeId,'',x+12,y+10,40,40,close,{icon:'cross',radius:10});
    this.text(title,x+66,y+(subtitle?21:30),20,C.text,900,'left',w-82-actionWidth);
    if(subtitle)this.text(subtitle,x+66,y+42,11.5,C.sub,500,'left',w-82-actionWidth);
    return {x,y,w,h};
  };

  P.roomCharacterPickerPanel = function () {
    const p=this.characterPicker,Y=this.YY,marks=Y.Profile.d?.tournament?.progress?.marks||0;
    const sub=`已解锁 ${Y.Profile.ownedChars().length} / ${Y.CHARS.length}  ·  ${marks} 羽印`;
    const {x,y,w,h}=this.roomPickerShell(p.title,sub,'roster-close',()=>{this.characterPicker=null;});
    const left=Math.floor((w-44)*.59),dx=x+left+28,dw=x+w-14-dx,top=y+62,foot=y+h-52;
    const filters=['全部','强攻','控场','灵动','技巧'];
    this.seg('roster-filter',x+14,top,left,32,filters.map(v=>[v,v]),p.filter,v=>{p.filter=v;this.scroll['character-grid']=0;},{size:12});
    const ordered=Y.characterOrder();
    const ids=ordered.filter(id=>p.filter==='全部'||Y.characterRole(id)===p.filter);
    const cols=Math.max(4,Math.min(6,Math.floor(left/76))),gap=7,cw=(left-(cols-1)*gap)/cols,ch=72,gy=top+40;
    this.scrollArea('character-grid',x+14,gy,left,foot-gy-8,Math.ceil(ids.length/cols)*(ch+gap)-gap,yy=>ids.forEach((id,i)=>{
      const bx=x+14+i%cols*(cw+gap),by=yy+Math.floor(i/cols)*(ch+gap),sel=p.value===id,st=Y.Profile.charStatus(id);
      if(by+ch<gy||by>foot-8)return;
      this.button('roster-'+id,'',bx,by,cw,ch,()=>{
        p.value=id;
        if(this.P.web&&Y.CharacterSprites)Y.CharacterSprites.load(this.skinArtId(id),['portrait','idle','expression'],'high');
      },{selected:sel,radius:10});
      this.roundPortrait(id,bx+cw/2,by+27,20,sel?C.gold:Y.lookOf(id).shirt,1.5);
      this.text(Y.charName(id),bx+cw/2,by+59,12,sel?C.gold:C.text,700,'center',cw-8);
      if(st.source==='trial')this.trialBadge(bx+3,by+3);
      if(!st.open){
        this.rect(bx+1,by+1,cw-2,ch-2,'rgba(9,18,31,.52)',9);
        this.icon('lock',bx+10,by+10,10,st.source==='cup'?C.cyan:st.canAfford?C.goldHi:C.sub);
        const tag=st.source==='cup'?'赛':st.price?String(st.price):'';
        if(tag){
          const tw=st.source==='cup'?17:24;
          this.rect(bx+cw-tw-3,by+3,tw,13,st.source==='cup'?'rgba(45,142,179,.85)':st.canAfford?'rgba(218,170,66,.92)':'rgba(26,45,66,.92)',4);
          this.text(tag,bx+cw-tw/2-3,by+10,8,st.canAfford?C.ink:st.source==='cup'?'#e7fbff':C.gold,800,'center');
        }
      }
      if(sel){this.circle(bx+cw-10,by+10,7,C.gold);this.icon('check',bx+cw-10,by+10,9,C.ink);}
      if(id===p.initial)this.rect(bx+10,by+ch-3,cw-20,2,C.green,1);
    }));
    const c=Y.char(p.value),curSt=Y.Profile.charStatus(c.id);
    this.rect(dx,top,dw,foot-top-8,'#152b40',12,C.line);
    this.text(Y.charName(c.id),dx+12,top+19,19,C.text,900,'left',dw-78);
    this.text(Y.characterRole(c.id),dx+dw-12,top+19,11,C.gold,700,'right');
    this.galleryFigure(c.id,dx+12,top+34,dw-24,foot-top-100);
    if(!curSt.open||curSt.source==='trial'){
      this.text(curSt.text,dx+dw/2,foot-58,10.5,curSt.source==='marks'?(curSt.canAfford?C.goldHi:C.sub):C.cyan,750,'center',dw-14);
    }
    const keys=[c.passive,...c.acts],step=(dw-16)/4,sy=foot-48;
    keys.forEach((id,i)=>{
      const cx=dx+8+(i+.5)*step;
      this.rect(cx-17,sy,34,34,this.alpha(Y.SKILLS[id].color,.12),9,C.line);
      this.icon(id,cx,sy+17,24,Y.SKILLS[id].color);
      this.buttons.push({id:'roster-skill-'+id,x:cx-step/2,y:sy-3,w:step,h:40,onClick:()=>this.openSkillInfo(id)});
    });
    const cancelW=Math.min(76,dw*.34);
    this.button('roster-cancel','取消',dx,foot,cancelW,40,()=>{this.characterPicker=null;},{size:14});
    const locked=!curSt.open, canBuy=locked&&curSt.source==='marks';
    const okLabel=canBuy?`${curSt.price} 羽印解锁`:locked?'锦标赛成就解锁':'确认更换';
    this.button('roster-confirm',okLabel,dx+cancelW+8,foot,dw-cancelW-8,40,()=>{
      if(!this.roomSelectionAvailable())return;
      if(canBuy){
        this.promptUnlockCharacter(c.id,{inRoom:true,onUnlocked:id=>{
          if(this.roomSelectionAvailable()){this.characterPicker=null;p.onConfirm(id);}
        }});
        return;
      }
      this.characterPicker=null;p.onConfirm(p.value);
    },{primary:!locked||curSt.canAfford,size:14,disabled:!this.roomSelectionAvailable()||(locked&&!canBuy)});
  };

  P.kitPicker = function () {
    const p=this.picker,Y=this.YY,room=this.app.roomState;
    if(p.live){
      const peer=p.live();
      if(!peer){this.closeKitPicker();return;}
      if(peer.char!==p.char || !peer.kit.every((id,i)=>id===p.sel[i])){
        p.focus=peer.kit[p.slot];p.gearPick={};this.scroll['kit-effect']=0;
      }
      if(peer.gear && p.gear && peer.gear[p.tab]!==p.gear[p.tab])delete p.gearPick[p.tab];
      p.char=peer.char;p.sel=peer.kit.slice();p.gear=peer.gear;p.initialGear=peer.gear;
    }
    const skills=p.room?!!room?.rules.skills:p.skills!==false;
    const gear=p.gear && (!p.room || this.app.roomGearOn());
    if(!skills&&!gear || p.room&&!room){this.closeKitPicker();return;}
    if(p.tab==='skill'&&!skills&&gear)p.tab='racket';
    if(!gear)p.tab='skill';
    const mode=p.room?Y.cleanCourtMode(room?.rules.courtMode):p.mode;
    const editable=this.kitCanEdit(),top=Math.max(62,this.capB+5),bottom=this.H-18;
    this.modalBase();
    this.header(p.readOnly?'对手搭配':gear?'出战搭配':'技能搭配','',()=>this.closeKitPicker(),'kit-close');
    if(gear){
      const tabs=[['skill','技能','spark'],...['racket','string','tension','shoe'].map(k=>[k,this.GA.CATS[k].name,this.GA.CATS[k].icon])];
      const left=PAD+164,tw=Math.min(76,(this.capL-left)/tabs.length);
      tabs.forEach(([key,label,icon],i)=>{
        const x=left+i*tw,active=p.tab===key,disabled=key==='skill'&&!skills;
        if(active)this.rect(x+2,10,tw-4,35,this.grad(0,10,0,45,[[0,'#2c4352'],[1,'#263846']]),6);
        const color=disabled?C.dim:active?C.gold:C.sub;
        this.icon(icon,x+tw/2-14,28,13,color);
        this.text(label,x+tw/2+7,28,12.5,color,active?800:600,'center');
        if(active)this.rect(x+tw*.2,43,tw*.6,2.5,C.gold,1);
        this.buttons.push({id:'gcat-'+key,x,y:8,w:tw,h:40,disabled,onClick:()=>{
          p.tab=key;this.prepGearList=null;this.prepStats=false;this.scroll['kit-gear-effect']=0;
        }});
      });
    }
    const char=Y.char(p.char),skill=Y.skillDescription(p.focus,mode);
    const span=this.W-2*PAD,detailW=Math.round(span*.325),railW=Math.round(span*.435),rx=this.W-PAD-railW;
    const stageX=PAD+detailW,stageW=rx-stageX;
    const isGear=p.tab!=='skill',cat=p.tab;
    const shown=isGear && (p.gearPick[cat]??p.gear[cat]);
    const preview=isGear?{...p.gear,[cat]:shown}:p.gear;
    const tone=isGear?this.GA.CATS[cat].color:skill?.color||C.cyan;
    this.kitStage(p.char,stageX,top,stageW,bottom-top,tone,preview);
    this.kineticBlade(rx,top,railW,bottom-top,{slantL:4,slantR:-4,accent:'#9ddbdc',accentWidth:2.2,top:'#2b4354',mid:'#1b3143',bot:'#132535',rimAlpha:.44,glowAlpha:.07});
    const x=rx+12,w=railW-24,footer=bottom-46;
    const readOnly=p.readOnly || (isGear && p.gearReadOnly);
    if(isGear)this.kitGearTab(p,shown,PAD,top,detailW,bottom-top,x,w,footer);
    else{
      this.kitDetail(p,skill,mode,PAD,top,detailW,bottom-top);
      this.kitSkillList(p,char,x,top,w,footer,mode);
    }
    const actW=Math.min(131,w*.49),leftW=w-actW-8;
    if(isGear){
      this.button('prep-gear-stats',this.prepStats?'装备效果':'属性对比',x,footer,leftW,37,()=>{this.prepStats=!this.prepStats;},{size:12,icon:'stats'});
    }else{
      this.button('pick-info-'+char.passive,'被动 · '+Y.SKILLS[char.passive].short,x,footer,leftW,37,
        ()=>char.passive==='jihui'?this.openMarketForms(mode):this.openSkillInfo(char.passive,mode),{size:12,icon:'spark'});
    }
    const save=(!isGear || p.editing) && !p.readOnly;
    const label=save?'保存搭配':readOnly?'关闭':'调整装备';
    this.button(save||readOnly?'kit-ok':'kit-edit',label,x+leftW+8,footer,actW,37,()=>{
      if(save)this.saveKitPicker();
      else if(readOnly)this.closeKitPicker();
      else if(this.beginLoadoutChange()){
        p.editing=true;
        p.gearPick={};
      }
    },{primary:true,icon:save||readOnly?'check':'gear',size:14,disabled:!p.readOnly&&!editable});
  };

  P.orderBadge = function(n,x,y){
    const g=this.g;g.save();g.translate(x,y);g.rotate(-.11);
    this.rect(-9,-8,19,19,'#0d2032',4);
    this.rect(-10,-10,20,19,this.grad(-10,-10,9,9,[[0,C.goldHi],[.32,C.gold],[1,C.goldLo]]),4);
    this.text(n,0,-.5,14,C.ink,900,'center');g.restore();
  };

  P.kitSkillList = function(p,char,x,top,w,footer,mode){
    const Y=this.YY,gap=8,slotW=(w-gap)/2,slotY=top+31,slotH=44;
    this.text(p.readOnly?'已装配':'已装配 · 点击卸下',x,top+15,13,C.text,800);
    this.text(p.sel.filter(Boolean).length+' / 2',x+w,top+15,11,C.dim,750,'right');
    p.sel.forEach((id,i)=>{
      const sx=x+i*(slotW+gap),cy=slotY+slotH/2;
      const active=p.slot===i,fill=active?'#33434a':'#14293b';
      this.rect(sx,slotY,slotW,slotH,fill,8,active?C.gold:'#3c5970',active?2:1);
      if(active)this.rect(sx+3,slotY+8,2.5,slotH-16,C.gold,1);
      if(id){
        this.skillIconTile(id,sx+21,cy,27);
        this.text(Y.SKILLS[id].name,sx+39,cy,12,C.text,800,'left',slotW-44);
        this.orderBadge(i+1,sx+6,slotY+3);
      }else{
        this.text('＋',sx+20,cy,19,C.dim,700,'center');this.text('空位',sx+39,cy,12,C.sub,600);
      }
      this.buttons.push({id:'kit-slot-'+i,x:sx,y:slotY,w:slotW,h:slotH,onClick:()=>this.pickKitSlot(i)});
    });
    const listY=slotY+slotH+28,ids=p.readOnly?p.sel.filter(Boolean):char.acts;
    this.text(!p.readOnly&&p.sel.includes(null)?'主动技能 · 点击填入空位':'主动技能 · 点击查看',x,listY-13,12,C.sub,750,'left',w);
    const rowH=Math.min(70,(footer-9-listY-10)/3);
    ids.forEach((id,i)=>{
      const sk=Y.skillDescription(id,mode),sy=listY+i*(rowH+5),cy=sy+rowH/2,order=p.sel.indexOf(id);
      const used=order>=0,focus=p.focus===id;
      this.rect(x+1,sy+2,w-1,rowH,'rgba(12,23,26,.3)',10);
      const stock=focus?[[0,'#304e60'],[1,'#294452']]:[[0,'#182e41'],[1,'#14283a']];
      this.rect(x,sy,w,rowH,this.grad(x,sy,x+w,sy+rowH,stock),10,focus?'#a1dbd9':used?'#455f75':C.hair,focus?1.5:1);
      const size=Math.min(37,rowH-7),cx=x+14+size/2;
      this.rect(cx-size/2,cy-size/2,size,size,this.mixHex('#263647',sk.color,.23),7);
      this.icon(id,cx,cy,size*.83,sk.color);
      const tx=cx+size/2+10;
      this.text(sk.name,tx,cy-7,13.5,C.text,850,'left',x+w-tx-10);
      this.text(sk.cost+' 能量',tx,cy+10,10.5,sk.color,700);
      if(used)this.orderBadge(order+1,x+10,sy+6);
      this.buttons.push({id:(p.readOnly?'inspect-':'pick-')+id,x,y:sy,w,h:rowH,onClick:()=>this.selectKitSkill(id)});
    });
    if(!ids.length)this.text('未装配主动技能',x+w/2,listY+rowH,13,C.sub,650,'center');
  };

  P.kitDetailHead = function(x,y,w,h,color,kicker,title,sub,icon,illustrate){
    const head=83,body='#192e40';
    this.rect(x+1,y+3,w,h,'rgba(13,20,22,.24)',10);
    this.rect(x,y,w,h,this.grad(x,y+head,x+w,y+h,[[0,body],[1,'#15293b']]),10,this.alpha(color,.62));
    const g=this.g;g.save();this.YY.rr(g,x,y,w,h,10);g.clip();
    this.rect(x,y,w,head,this.grad(x,y,x+w,y+head,[[0,'#f5eddd'],[.56,'#ebe4d3'],[1,'#cbd3ca']]),0);
    g.save();g.globalAlpha=.09;this.icon(icon,x+w-19,y+head-11,86,'#284756');g.restore();
    this.rect(x,y+head-3,w,3,color,1);g.restore();
    const cx=x+33,cy=y+head/2;
    this.circle(cx,cy,24,'#273d45','#fff6de',1.5);
    if(illustrate)illustrate(cx,cy);else this.icon(icon,cx,cy,32,color);
    const tx=x+65;
    this.text(kicker,tx,y+21,10.5,'#506366',750);
    this.text(title,tx,y+44,18,'#1e363c',900,'left',w-71);
    this.text(sub,tx,y+65,11,'#435f65',700,'left',w-71);
  };

  P.kitDetail = function(p,skill,mode,x,y,w,h){
    const head=83,footer=y+h-54;
    this.kitDetailHead(x,y,w,h,skill?.color||C.cyan,skill?'技能详情':'出战技能',skill?.name||'空位',
      skill?(skill.passive?'被动技能':'主动技能  ·  '+skill.cost+' 能量'):'尚未装配',p.focus||'racket');
    if(skill){
      this.skillProse('kit-effect',skill.prose,x+13,y+head+13,w-31,footer-y-head-21,{size:13,lead:20});
      this.button('pick-info-'+p.focus,'招式图鉴',x+12,footer,w-24,44,()=>this.openSkillInfo(p.focus,mode),{icon:'book',size:12});
    }else this.wrap(p.readOnly?'此处尚未装配技能。':'可以保留空位，或点击下方技能装配。',x+16,y+head+25,w-32,13,C.sub,22);
  };

  P.kitStage = function(id,x,y,w,h,tone,gear){
    const g=this.g,cx=x+w/2,cy=y+h*.46,r=w*.43,foot=y+h-43;
    g.save();
    // Let the studio light fall off outside the figure before the side panels are drawn.
    const radius=Math.max(w*.74,h*.46),glow=g.createRadialGradient(cx,cy,0,cx,cy,radius);
    glow.addColorStop(0,'rgba(140,173,230,.29)');glow.addColorStop(.52,'rgba(99,137,197,.13)');glow.addColorStop(1,'rgba(73,102,158,0)');
    g.fillStyle=glow;g.fillRect(cx-radius,cy-radius,2*radius,2*radius);
    g.beginPath();g.rect(x,y,w,h);g.clip();
    g.strokeStyle=this.alpha(tone,.26);g.lineWidth=1;
    g.beginPath();g.arc(cx,cy,r+5,0,Math.PI*2);g.stroke();
    g.beginPath();g.arc(cx,cy,r,.44,Math.PI*1.80);g.stroke();
    const floor=g.createRadialGradient(0,0,0,0,0,1);
    floor.addColorStop(0,'rgba(161,193,244,.32)');floor.addColorStop(.64,'rgba(97,136,204,.18)');floor.addColorStop(1,'rgba(97,136,204,0)');
    g.save();g.translate(cx,foot);g.scale(w*.49,12);g.fillStyle=floor;g.fillRect(-1,-1,2,2);g.restore();
    g.beginPath();g.ellipse(cx,foot,w*.33,5,0,0,Math.PI*2);
    g.strokeStyle=this.alpha(tone,.60);g.stroke();
    g.beginPath();g.ellipse(cx,foot,w*.40,7,0,0,Math.PI*2);g.strokeStyle=this.alpha(tone,.30);g.stroke();
    this.kitFigure(id,gear,x+2,y+5,w-4,foot-y-5);
    if(this.picker.tab==='tension'&&gear){
      const dialX=cx-w*.20;
      this.GA.dial(g,dialX,foot+20,13,gear.tension,{mini:true,res:this.res()});
      this.text(gear.tension+' 磅',dialX+20,foot+20,15,C.gold,800);
    }else this.text(this.YY.charName(id),cx,foot+21,17,C.text,850,'center',w-10);
    g.restore();
  };

  P.kitFigure = function(id,gear,x,y,w,h){
    const p=this.picker,Y=this.YY;
    let appearance=null;
    if(gear && p.tab!=='skill'){
      const key=[id,gear.racket,gear.string,gear.shoe].join('/');
      if(p.gearArt?.key!==key)p.gearArt={key,...portraitGear.create(Y,id,gear)};
      appearance=p.gearArt;
    }
    const stand=appearance?.useStand && (p.tab==='racket'||p.tab==='string');
    // The painted idle owns the framing, clock, expressions and async loading,
    // exactly as it does on the character page.
    const figure=Y.CharacterSprites.figure(this.g,id,x,y,stand?w*.85:w,h,this.now,appearance?.drawLayer);
    if(!figure){
      this.text('立绘暂未加载',x+w/2,y+h/2,12,C.dim,600,'center');
      return;
    }
    if(stand && !figure.pose.loading){
      const size=Math.min(h*.41,w*.58),g=this.g;
      if(!appearance.stand){
        const cv=Y.platform.createCanvas();cv.width=112;cv.height=242;
        const ctx=cv.getContext('2d');ctx.translate(56,121);
        this.GA.racket(ctx,Y.GEAR_ART.racket[gear.racket],224,{thread:Y.GEAR_ART.string[gear.string]});
        appearance.stand=cv;
      }
      g.save();g.translate(x+w*.83,y+h-2);g.rotate(.17);
      this.rect(-size*.13,-3,size*.26,3,C.edge,1.5);
      g.drawImage(appearance.stand,-size*56/242,-size,size*112/242,size);g.restore();
    }
  };

  P.kitGearTab = function(p,shown,x,y,w,h,rx,rw,footer){
    const Y=this.YY,cat=p.tab,meta=this.GA.CATS[cat],tuning=cat==='tension',item=tuning?null:Y.gear(shown);
    const tone=tuning?this.GA.zoneOf(shown)[3]:this.GA.tier(item).color;
    const showValue=v=>{
      p.gearPick[cat]=v;
      this.scroll['kit-gear-effect']=0;
      if(p.editing && !p.gearReadOnly && this.kitCanEdit())p.gear[cat]=v;
    };
    this.kitDetailHead(x,y,w,h,tone,meta.name+'详情',tuning?shown+' 磅':item.name,
      tuning?this.GA.zoneOf(shown)[2]:item.spec,meta.icon,(cx,cy)=>this.gearThumb(item||'tension',cx-20,cy-20,40,40,{value:shown,bare:true,pad:1}));
    const bx=x+13,by=y+97,bw=w-29,bh=h-111;
    if(this.prepStats)this.statCompare(cat,shown,bx,by,bw,Math.min(142,bh),tuning?{tension:shown}:null,{...p.gear,[cat]:p.initialGear[cat],char:p.char});
    else{
      const blocks=tuning?[[Y.tensionNote(shown),C.text]]:[[item.trait?.name||this.GA.meta(item).tag,tone],[item.trait?.desc||item.desc,C.text],[item.cost,C.orange]];
      const lines=blocks.filter(([v])=>v).map(([v,c])=>({rows:this.lines(v,bw-7,13),color:c}));
      const lead=20,height=lines.reduce((n,b)=>n+b.rows.length*lead+8,0);
      this.scrollArea('kit-gear-effect',bx,by,bw,bh,height,yy=>{
        for(const block of lines){for(const line of block.rows){this.text(line,bx+2,yy+10,13,block.color);yy+=lead;}yy+=8;}
      },{fade:false});
    }
    this.text(tuning?'穿线磅数':p.readOnly||p.gearReadOnly?'出战'+meta.name:meta.name+'选择',rx,y+18,14,C.text,800);
    this.text(p.editing&&!p.gearReadOnly?'点选装配':p.readOnly||p.gearReadOnly?'出战装备':'点选试穿',rx+rw,y+18,10.5,C.sub,650,'right');
    const listY=y+37,gap=7,cw=(rw-gap)/2;
    if(tuning){
      const rh=Math.min(62,(footer-listY-57)/2);
      [21,24,26,29].forEach((v,i)=>{
        const xx=rx+i%2*(cw+gap),yy=listY+Math.floor(i/2)*(rh+gap),z=this.GA.zoneOf(v),used=this.GA.zoneOf(p.gear.tension)[2]===z[2];
        this.rect(xx,yy,cw,rh,used?'#2b485b':'#152b3f',10,shown===v?C.cyan:C.line);
        this.GA.dial(this.g,xx+21,yy+rh/2,13,v,{mini:true,res:this.res()});
        this.text(v+' 磅',xx+42,yy+rh*.35,14,C.text,850);
        this.text(z[2],xx+42,yy+rh*.69,10.5,C.sub,650);
        this.buttons.push({id:'tpre-'+v,x:xx,y:yy,w:cw,h:rh,disabled:p.readOnly||p.gearReadOnly,onClick:()=>showValue(v)});
      });
      const sy=listY+2*(rh+gap)+3;
      this.button('tension-minus','−',rx,sy,42,34,()=>showValue(shown-1),{disabled:p.readOnly||p.gearReadOnly||shown<=Y.TENSION.min,size:21});
      this.text(shown+' 磅',rx+rw/2,sy+17,17,C.gold,850,'center');
      this.button('tension-plus','+',rx+rw-42,sy,42,34,()=>showValue(shown+1),{disabled:p.readOnly||p.gearReadOnly||shown>=Y.TENSION.max,size:20});
      return;
    }
    const items=p.readOnly||p.gearReadOnly?[Y.gear(p.gear[cat])]:Y.GEAR[cat],vh=footer-listY-8,rowH=Math.min(63,(vh-2*gap)/3),stride=rowH+gap,key=p.char+'/'+cat;
    if(this.prepGearList!==key){
      this.prepGearList=key;this.scroll['kit-gear-list']=Math.max(0,Math.floor(items.indexOf(item)/2)*stride-vh+rowH);
    }
    this.scrollArea('kit-gear-list',rx,listY,rw,vh,Math.ceil(items.length/2)*stride-gap,yy=>items.forEach((it,i)=>{
      const xx=rx+i%2*(cw+gap),sy=yy+Math.floor(i/2)*stride,used=p.gear[cat]===it.id,on=it.id===shown;
      if(sy+rowH<listY||sy>listY+vh)return;
      this.rect(xx,sy,cw,rowH,used?'#2b485b':'#152b3f',11,on?C.gold:used?'#526e82':C.line,on?2:1);
      const size=Math.min(37,rowH-5,cw*.31),mid=sy+rowH/2;
      this.gearThumb(it,xx+5,mid-size/2,size,size,{bare:true,pad:1});
      const name=it.name.split('·'),tx=xx+size+8;
      this.text(name.at(-1),tx,mid-6,12,C.text,800,'left',cw-size-12);
      this.text(name.length>1?name[0]:this.GA.meta(it).tag,tx,mid+10,10,C.dim,600,'left',cw-size-12);
      if(used){this.circle(xx+cw-8,sy+8,6.5,C.gold);this.icon('check',xx+cw-8,sy+8,8,C.ink);}
      this.buttons.push({id:'gitem-'+it.id,x:xx,y:sy,w:cw,h:rowH,onClick:()=>showValue(it.id)});
    }),{bleed:1,fade:false});
  };

  P.skillIconTile = function(id,cx,cy,size){
    if(size<=0)return;
    const color=this.YY.SKILLS[id].color;
    this.rect(cx-size/2,cy-size/2,size,size,this.alpha(color,.15),5);
    this.icon(id,cx,cy,size*.78,color);
  };
  P.venuePreview = function (id,x,y,w,h,radius=12) {
    this.venuePreviews ||= new Map();
    const g=this.g;
    g.save();this.YY.rr(g,x,y,w,h,radius);g.clip();
    if(id==='random'){
      const ids=this.YY.VENUE_IDS;
      for(let i=0;i<4;i++)this.venuePreview(ids[i],x+(i%2)*w/2,y+Math.floor(i/2)*h/2,w/2,h/2,0);
      this.rect(x,y,w,h,'rgba(4,12,25,.35)',0);this.circle(x+w/2,y+h/2,18,'rgba(8,19,35,.8)',C.gold);this.text('?',x+w/2,y+h/2,24,C.gold,900,'center');
    }else{
      let cv=this.venuePreviews.get(id);
      if(!cv){cv=this.YY.venueThumb(id,480,240);this.venuePreviews.set(id,cv);}
      g.drawImage(cv,x,y,w,h);
    }
    g.restore();
  };
  P.openMatchSettings = function (back) {
    const a=this.app,room=back==='lobby'?a.roomState:null;
    if(room&&a.net.player===0&&room.players[0]?.ready)a.roomReady();
    a.matchSettingsBack=back;
    a.matchSettingsDraft={target:room?.rules.target||a.settings.target,venue:back==='matchmaking'?'random':room?.venueChoice||room?.venue||a.settings.venue,revision:room?.revision};
    a.show('matchSettings');
  };
  P.formatButton = function (x,y,w,back) {
    const a=this.app,room=back==='lobby'?a.roomState:null,n=room?.rules.target||a.settings.target;
    const venue=back==='matchmaking'?'random':room?.venueChoice||room?.venue||a.settings.venue,label=this.YY.VENUES[venue]?.name||'随机场馆';
    this.button('match-format',n+' 分 · '+label,x,y,w,40,()=>this.openMatchSettings(back),{size:12,icon:'map',color:C.gold});
  };
  P.matchSettings = function () {
    const a=this.app,Y=this.YY,W=this.W,H=this.H,room=a.matchSettingsBack==='lobby'?a.roomState:null,host=!room||a.net.player===0&&room.kind!=='booking',matching=a.matchSettingsBack==='matchmaking';
    const d=a.matchSettingsDraft||(a.matchSettingsDraft={target:room?.rules.target||a.settings.target,venue:room?.venueChoice||room?.venue||a.settings.venue,revision:room?.revision});
    this.header('赛制与场馆','',()=>a.show(a.matchSettingsBack||'ai'));
    const left=Math.min(222,W*.29),gap=16,rx=PAD+left+gap,rw=W-PAD-rx,top=64,bottom=H-76;
    this.card(PAD,top,left,bottom-top,{glow:this.alpha(C.gold,.12)});
    this.text('选择分制',PAD+16,top+22,14,C.gold,800);
    const options=[[7,'短局'],[15,'中局'],[21,'完整局']],ch=(bottom-top-78)/3;
    options.forEach(([n,label],i)=>{
      const y=top+42+i*(ch+6),rule=Y.matchFormat(n),sel=d.target===n;
      this.button('format-'+n,'',PAD+12,y,left-24,ch,()=>{d.target=n;},{selected:sel,disabled:!host,radius:12});
      this.text(n,PAD+26,y+ch*.43,25,sel?C.gold:C.text,900);
      this.text('分 · '+label,PAD+67,y+ch*.34,12,C.text,700);
      this.text('封顶 '+rule.cap+' 分',PAD+67,y+ch*.72,11,C.dim,500);
      if(sel)this.icon('check',PAD+left-28,y+ch*.45,15,C.gold);
    });

    this.text(matching?'匹配场馆随机 · 场馆一览':'选择场馆',rx,top+10,14,C.cyan,800);
    const randomAllowed=!room||a.net.features.includes('random-venue-v1');
    this.button('map-random','随机场馆',rx+rw-110,top-4,110,28,()=>{d.venue='random';},{selected:d.venue==='random',disabled:!host||matching||!randomAllowed,size:11,icon:'retry',radius:9});
    const ids=Y.VENUE_IDS,cols=3,cw=(rw-16)/3,gh=Math.min(102,(bottom-top-38)/2),listY=top+30,listH=bottom-listY;
    this.scrollArea('venue-grid',rx,listY,rw,listH,Math.ceil(ids.length/cols)*(gh+8)-8,yy=>ids.forEach((id,i)=>{
      const x=rx+i%cols*(cw+8),y=yy+Math.floor(i/cols)*(gh+8),sel=d.venue===id;
      this.card(x,y,cw,gh,{radius:12,stroke:sel?C.gold:'rgba(135,195,235,.2)'});
      this.venuePreview(id,x+3,y+3,cw-6,gh-29,9);
      this.text(Y.VENUES[id]?.name||'随机场馆',x+10,y+gh-14,11.5,sel?C.gold:C.text,sel?800:600,'left',cw-30);
      if(sel){this.circle(x+cw-15,y+16,9,C.gold);this.icon('check',x+cw-15,y+16,10,C.ink);}
      this.buttons.push({id:'map-'+id,x,y,w:cw,h:gh,onClick:()=>{d.venue=id;},disabled:!host||matching});
    }));
    const label=Y.VENUES[d.venue]?.name||'随机场馆';
    this.text(d.target+' 分制 · '+label,PAD,H-53,14,C.text,800);
    if(d.venue==='random')this.text('每局开赛时抽取，双方使用同一球馆',PAD,H-31,10.5,C.dim,500,'left',W-PAD*2-Math.min(210,W*.29)-14);

    const bw=Math.min(210,W*.29);
    this.button('match-settings-confirm',host?'确认设置':'返回房间',W-PAD-bw,H-62,bw,46,()=>{
      if(host){
        if(room&&d.revision!==room.revision){this.P.toast('房间设置已变化，请重新选择');this.openMatchSettings('lobby');return;}
        if(room)a.roomConfigure({target:d.target,venue:d.venue});
        else{a.settings.target=d.target;if(matching)a.saveSettings();else a.setVenueSetting(d.venue);}
      }
      a.show(a.matchSettingsBack||'ai');
    },{primary:true,icon:'check',size:16,disabled:!!room&&host&&(a.net.status!=='connected'||a.net.reconnectRemaining()!=null)});
  };

  P.openSkillInfo = function (id, mode) {
    if (!this.YY.SKILLS[id]) return;
    const a = this.app, roomMode = (this.picker?.room || this.characterPicker?.room) ? a.roomState?.rules?.courtMode : undefined;
    const fixedMode = this.characterPicker?.fixedSkillMode;
    this.info = { id, screen: a.screen, fixedMode, mode: this.YY.cleanCourtMode(fixedMode ?? mode ?? roomMode ?? a.skillInfoMode ?? a.settings.courtMode),
      tab: 'guide', time: 0, last: this.P.now() / 1000, speed: 1, paused: false };
    this.scroll['skill-info'] = this.scroll['gallery-detail'] = 0;
    if(id==='jihui')this.scroll['market-form-detail']=0;
    a.requestDraw();
  };
  P.skillProse = function (id, text, x, y, w, h, { size = 14, lead = 23, color = C.text } = {}) {
    if (h < lead) return 0;
    const width = w - 4, layouts = this.skillProseLayouts ||= new Map();
    let layout = layouts.get(id);
    if (layout?.text !== text || layout?.width !== width || layout?.size !== size || layout?.lead !== lead) {
      const rows = [], cards = [], recipes = Object.values(this.YY.BOTANY_RECIPES);
      const sectionThemes = {
        释放方式: { color: '#7ee0ff', fill: 'rgba(95,212,255,.07)', border: 'rgba(95,212,255,.24)' },
        触发方式: { color: '#7ee0ff', fill: 'rgba(95,212,255,.07)', border: 'rgba(95,212,255,.24)' },
        具体效果: { color: '#8de5b5', fill: 'rgba(141,229,181,.06)', border: 'rgba(141,229,181,.22)' },
        七色效果: { color: '#c8b5f8', fill: 'rgba(200,181,248,.07)', border: 'rgba(200,181,248,.24)' },
        说明事项: { color: '#ff968b', fill: 'rgba(255,138,147,.07)', border: 'rgba(255,138,147,.24)' },
      };
      const hasSections = /【[^】]+】/u.test(text);
      const padX = 10, padTop = 7, padBot = 7, cardGap = 7;
      const tagSize = Math.max(10, Math.round(size - 3)), tagH = 18;
      let height = 0;
      const pushCard = (tag, copy, theme, textTint = C.text) => {
        if (cards.length) height += cardGap;
        const cardTop = height;
        const innerW = width - padX * 2;
        let cursor = cardTop + (tag ? padTop + tagH + 5 : 2);
        const lines = this.richLines(copy, innerW, size);
        for (const line of lines) {
          rows.push({ line, top: cursor, color: textTint });
          cursor += lead;
        }
        const cardH = (cursor - cardTop) + (tag ? padBot - 2 : 4);
        if (tag) {
          const tagW = this.measure(tag, tagSize, 800) + 12;
          cards.push({ top: cardTop, h: cardH, tag, tagW, ...theme });
        }
        height = cardTop + cardH;
      };
      for (const chunk of text.split(/(?=【[^】]+】)/u)) {
        const trimmed = chunk.trim();
        if (!trimmed) continue;
        if (!trimmed.startsWith('【')) {
          if (hasSections) pushCard('核心功能', trimmed, { color: C.gold, fill: 'rgba(255,207,118,.07)', border: 'rgba(255,207,118,.22)' });
          else pushCard(null, trimmed, null, color);
          continue;
        }
        const end = trimmed.indexOf('】');
        const rawTag = end > 0 ? trimmed.slice(1, end) : '';
        const body = end > 0 ? trimmed.slice(end + 1).trim() : trimmed;
        const recipe = recipes.find(r => body.startsWith(r.name + '：'));
        if (recipe) {
          const cut = body.indexOf('：');
          pushCard(rawTag + ' · ' + recipe.name, body.slice(cut + 1).trim(), {
            color: recipe.color, fill: this.alpha(recipe.color, .08), border: this.alpha(recipe.color, .28),
          });
        } else if (sectionThemes[rawTag]) {
          pushCard(rawTag, body, sectionThemes[rawTag]);
        } else {
          pushCard(rawTag || '说明', body, sectionThemes.具体效果);
        }
      }
      layout = { text, width, size, lead, rows, cards, height, padX, tagSize, tagH, padTop, hasSections };
      layouts.set(id, layout);
    }
    const draw = top => {
      for (const card of layout.cards) {
        const cy = top + card.top;
        if (cy + card.h < y || cy > y + h) continue;
        this.rect(x, cy, width, card.h, card.fill, 7, card.border, 1);
        this.rect(x, cy + 6, 2.5, Math.max(4, card.h - 12), card.color, 1.5);
        const bx = x + layout.padX, by = cy + layout.padTop;
        this.rect(bx, by, card.tagW, layout.tagH, this.alpha(card.color, .16), 4, this.alpha(card.color, .34), .8);
        this.text(card.tag, bx + 6, by + layout.tagH / 2 + .5, layout.tagSize, card.color, 800);
      }
      const textX = x + (layout.hasSections ? layout.padX : 4);
      for (const row of layout.rows) {
        const yy = top + row.top;
        if (yy + lead < y || yy > y + h) continue;
        this.richDraw([row.line], textX, yy + lead / 2, lead, size, row.color || color);
      }
    };
    if (layout.height <= h) { draw(y); return 0; }
    return this.scrollArea(id, x, y, w, h, layout.height, draw, { bleed: 2, fade: false });
  };
  P.skillModeToggle = function(){};
  P.skillDetailsScroll = function (id, x, y, w, h, sections) {
    const size = 14, lead = 21, width = w - 6;
    const blocks = sections.filter(([, value]) => value).map(([label, value]) => {
      const lines = this.richLines(value, width, size);
      return { label, lines, height: 28 + lines.length * lead };
    });
    const total = blocks.reduce((sum, block) => sum + block.height, 0) + 4;
    this.scrollArea(id, x, y, w, h, total, top => {
      let yy = top;
      for (const block of blocks) {
        if (yy + block.height > y && yy < y + h) {
          this.text(block.label, x, yy + 10, 11.5, C.cyan, 800, 'left', width);
          this.richDraw(block.lines, x, yy + 30, lead, size, C.text);
          this.rect(x, yy + block.height - 4, width, 1, C.hair, 0);
        }
        yy += block.height;
      }
    }, { bleed: 2 });
  };
  P.openMarketForms = function (mode, seat) {
    this.openSkillInfo('jihui',mode);
    this.info.tab='performance';
    this.info.formSeat=seat;
  };
  P.marketFormsPanel = function () {
    const Y=this.YY, a=this.app, inf=this.info, tiers=this.marketTiers();
    const market=(a.isOnline()?a.view:a.match)?.players?.[inf.formSeat]?.market;
    const current=market ? (Y.marketDebt(market)?0:Y.marketTier(market)+1) : null;
    const selected=inf.formIndex??current??(Y.marketTier(500)+1), tier=tiers[selected];
    this.modalBase();
    this.button('skill-info-close','',PAD,10,42,42,()=>{
      if(inf.fromGallery){inf.gallery=true;inf.tab='guide';inf.fromGallery=false;}
      else this.info=null;
    },{icon:'back',radius:12});
    this.text('果哥 · 形态图鉴',PAD+56,30,22,C.text,900);
    const infoWidth=110;
    this.button('forms-skill-guide','被动说明',this.capL-infoWidth,12,infoWidth,34,()=>{
      inf.tab='guide';this.scroll['skill-info']=0;
    },{icon:'info',size:12,radius:9});

    const top=62,h=this.H-top-16,rail=Y.clamp(Math.round(this.W*.27),200,230);
    const x=PAD+rail+14,w=this.W-PAD-x,row=Math.min(52,h/tiers.length);
    tiers.forEach((t,i)=>{
      const y=top+i*row,on=selected===i;
      this.button('market-form-'+i,'',PAD,y,rail,row-3,()=>{
        inf.formIndex=i;this.scroll['market-form-detail']=0;
      },{selected:on,radius:8});
      this.rect(PAD+8,y+8,3,row-19,t.color,1.5);
      this.text(t.name,PAD+18,y+(row-3)/2,14,on?C.gold:C.text,700,'left',rail-116);
      this.text(t.range+' 金',PAD+rail-10,y+(row-3)/2,11,C.sub,600,'right',94);
    });
    this.card(x,top,w,h,{radius:14,stroke:this.alpha(tier.color,.48)});
    this.figure(this.marketLook(tier.coins),x+49,top+80,67);
    this.text(tier.name,x+94,top+(market?23:31),22,tier.color,800,'left',w-110);
    this.text(tier.range+' 金  ·  '+tier.racket+' / '+tier.shoe,x+94,top+(market?48:58),12,C.sub,600,'left',w-108);
    if(market){
      const who=a.mode==='local'?(inf.formSeat+1)+'号':inf.formSeat===(a.isOnline()?a.playerIndex:0)?'你':'对手';
      this.text('本局 · '+who+' · '+market.coins+' 金 · '+tiers[current].name,x+94,top+70,12,C.gold,600,'left',w-108);
    }
    this.rect(x+16,top+88,w-32,1,C.hair);
    const sections=[['形态效果',tier.perk]];
    const shoe=tiers.findIndex(t=>t.min===600);
    if(selected>shoe)sections.push(['同时生效',tiers.slice(shoe,selected).map(t=>t.name).join('、')+'的特性继续生效。']);
    const pct=m=>Math.round(m*100)+'%';
    sections.push(['装备属性（标准装备为100%）',
      '移动速度 '+pct(tier.move)+'　起跳初速 '+pct(tier.jump)+'　触球范围 '+pct(tier.reach)+'\n'+
      '移动加速度 '+pct(tier.accel??tier.move)+'　扣杀力量系数 '+pct(tier.power)+'　扣杀体耗 '+pct(tier.smashCost??1)+
      (tier.timing?'\n击球时机宽容度 '+pct(tier.timing)+'　挥拍用时 '+pct(tier.swing):'')],
      ['金币与升降档','开局500金。亲手回球赚15金，完美回球共赚30金。赢一分赚100金，丢一分扣120金。余额达到下一档门槛就会升档。跌破当前档位门槛超过60金才降档，余额归零则立即入狱。']);
    this.skillDetailsScroll('market-form-detail',x+18,top+99,w-38,h-111,sections);
  };
  P.plantRecipePanel = function () {
    const Y=this.YY,inf=this.info,entries=Object.entries(Y.BOTANY_RECIPES);
    const key=inf.recipeKey||entries[0][0],recipe=Y.BOTANY_RECIPES[key];
    this.modalBase();
    this.header('三拍育种 · 植物图鉴','同样的三拍可以换顺序',()=>{inf.tab='guide';});
    const top=Math.max(76,this.capB+16),gap=7,left=(this.W-2*PAD)*.51;
    const cellW=(left-gap)/2,cellH=Math.min(55,(this.H-top-PAD-gap*4)/5);
    entries.forEach(([code,r],i)=>{
      const x=PAD+(i%2)*(cellW+gap),y=top+Math.floor(i/2)*(cellH+gap);
      this.button('recipe-'+code,'',x,y,cellW,cellH,()=>{inf.recipeKey=code;this.scroll['plant-details']=0;},{selected:code===key,radius:8});
      Y.SkillIcons.draw(this.g,r.species,x+19,y+cellH*.5,26,r.color);
      this.text(r.name,x+38,y+cellH*.36,12,C.text,700,'left',cellW-43);
      this.text(Y.botanyNotation([...code]),x+38,y+cellH*.74,10,r.color,600,'left',cellW-43);
    });
    const x=PAD+left+13,w=this.W-PAD-x,bottom=this.H-PAD;
    this.rect(x,top,w,bottom-top,'#19382f',12,'#517262');
    this.text(recipe.name,x+14,top+22,19,C.text,800);
    const ground=top+Math.min(110,(bottom-top)*.39);
    const k=Math.min(38,(ground-top-29)*.65,w/8);
    for(let stage=0;stage<3;stage++){
      const cx=x+(stage+.5)*w/3;
      Y.SkillFX.plantArt(this.g,{k:'specimen',recipe:recipe.species,stage,age:[.2,1,2.5][stage]},cx,ground,k,this.now);
      this.text(['种子','幼苗','成熟'][stage],cx,ground+11,10,C.text,600,'center');
    }
    const detailY=ground+32,tryY=bottom-39;
    this.skillProse('plant-details',recipe.text,x+14,detailY,w-28,tryY-detailY-5,{size:13,lead:20});
    const canTry=this.app.canTrySkill();
    this.button('recipe-try',canTry?'带此配方试种':'对局后可试种',x+12,tryY,w-24,31,()=>this.app.trySkill('luchao',inf.mode,null,key),{primary:true,disabled:!canTry,size:12});
  };
  P.skillReplayToolbar = function (x, y, w, replay, sk) {
    const { g, info: inf } = this, h = 34, yMid = y + h / 2;
    const toggleWidth = 64, restartWidth = 62, speedWidth = 51;
    const stagesX = x + toggleWidth + restartWidth + speedWidth + 14;
    const sw = (x + w - stagesX - 4) / 3;
    this.rect(x, y, w, h, '#142536', 6, C.hair);
    const button = (id, label, bx, bw, action, opt = {}) => {
      const pressed = this.isPressed(id), color = opt.selected ? C.goldHi : C.sub;
      if (pressed || opt.selected) this.rect(bx + 3, y + 3, bw - 6, h - 6, opt.selected ? '#55452e' : '#34506a', 4);
      if (opt.icon) this.icon(opt.icon, bx + (label ? 14 : bw / 2), yMid, 14, color);
      if (label) this.text(label, bx + (opt.icon ? 25 : bw / 2), yMid + .5, 12.5, color, opt.selected ? 800 : 700, opt.icon ? 'left' : 'center', bw - (opt.icon ? 28 : 6));
      this.buttons.push({ id, x: bx, y, w: bw, h, onClick: action });
    };
    button('demo-play', inf.paused ? '播放' : '暂停', x + 2, toggleWidth, () => { inf.paused = !inf.paused; }, { icon: inf.paused ? 'play' : 'pause' });
    button('demo-replay', '重播', x + 2 + toggleWidth, restartWidth, () => { inf.time = 0; inf.paused = false; }, { icon: 'retry' });
    button('demo-speed', inf.speed === 1 ? '1×' : '0.5×', x + 2 + toggleWidth + restartWidth, speedWidth, () => { inf.speed = inf.speed === 1 ? .5 : 1; }, { selected: inf.speed !== 1 });
    this.rect(stagesX - 6, y + 8, 1, h - 16, REPLAY_TRIM, 0);
    ['准备', sk.passive ? '触发' : '发动', '效果'].forEach((label, i) => {
      const bx = stagesX + i * sw;
      button('demo-step-' + i, label, bx, sw, () => { inf.time = replay.cueTime(i); inf.paused = true; }, { selected: replay.stage === i });
      if (i < 2) {
        g.fillStyle = '#567386';
        g.fillRect(bx + sw, yMid - 2, 1, 5);
      }
    });
  };
  P.drawSkillReplay = function (x, y, w, bottom, view, replay, sk) {
    const Y = this.YY, g = this.g, inf = this.info;
    const toolbarY = bottom - 34, captionH = 30, fieldY = y + 25, fieldBottom = toolbarY - captionH - 5;
    const h = fieldBottom - fieldY, mid = x + w / 2, right = x + w;
    this.rect(x, y, w, toolbarY - y - 5, REPLAY_FRAME, 9, this.alpha(sk.color, .42));
    g.save();
    Y.rr(g, x + 1, y + 1, w - 2, toolbarY - y - 7, 8);
    g.clip();
    view.draw(g, x + 1, fieldY, w - 2, h, inf.time, this.scale * this.app.R.dpr);
    const readout = Y.skillReplayReadout(replay);
    this.rect(x + 1, y + 1, w - 2, 24, '#192e3f', 0);
    this.rect(x + 1, fieldY, w - 2, 1, this.alpha(sk.color, .25), 0);
    this.circle(x + 13, y + 13, 2.5, sk.color);
    this.text('实战回放', x + 21, y + 13, 11.5, C.sub, 750);
    this.text(replay.m.names[0], mid - 34, y + 13, 11.5, sk.color, 800, 'right', w * .19);
    this.text(readout.score, mid, y + 13, 13.5, C.goldHi, 900, 'center');
    this.text(replay.m.names[1], mid + 34, y + 13, 11.5, C.text, 700, 'left', w * .19);
    if (readout.note) {
      this.chip(readout.note, right - 10, fieldY + 13, C.goldHi,
        { align: 'right', size: 10.5, h: 18, fill: '#102034ee' });
    }
    this.rect(x + 1, fieldBottom, w - 2, captionH, '#102131', 0);
    this.rect(x + 1, fieldBottom, w - 2, 1, this.alpha(sk.color, .25), 0);
    const captionY = fieldBottom + captionH / 2 + 1, resWidth = Math.min(w * .46, this.measure(readout.resources, 11, 650));
    this.rect(x + 11, captionY - 6, 2.5, 13, sk.color, 1.5);
    this.text(readout.effect || replay.labels[replay.stage], x + 19, captionY, 13, C.text, 800, 'left', w - resWidth - 47);
    this.text(readout.resources, right - 11, captionY, 11, C.dim, 650, 'right', resWidth + 1);
    g.restore();
    this.skillReplayToolbar(x, toolbarY, w, replay, sk);
  };
  P.skillInfoPanel = function () {
    if(this.info.id==='luchao'&&this.info.tab==='botany')return this.plantRecipePanel();
    if(this.info.id==='jihui'&&this.info.tab==='performance')return this.marketFormsPanel();
    const Y=this.YY,a=this.app,W=this.W,H=this.H,inf=this.info,sk=Y.skillDescription(inf.id,inf.mode),guide=Y.skillGuide(inf.id,inf.mode);
    if(!sk||!guide){this.info=null;return;}
    const now=this.now;
    if(!inf.paused)inf.time+=Math.max(0,Math.min(.06,now-inf.last))*inf.speed;
    inf.last=now;
    this.modalBase();
    const c = Y.char(guide.owner), keys = [c.passive, ...c.acts], span = W - 2 * PAD, focus = !!inf.focus;
    const view = this.skillReplayView ||= new Y.SkillReplayView(), replay = view.load(inf.id,inf.mode);
    const actionsEnd = Math.min(W - PAD, this.capL), modeX = actionsEnd - 165;
    const toggleX = modeX - 88, top = Math.max(54, this.capB + 4), bottom = H - 12;
    this.button('skill-info-close', '', PAD, 8, 40, 38, () => {
      if(focus)inf.focus=false;else this.info=null;
    }, { icon: focus ? 'back' : 'cross', iconSize: 18, radius: 7, flat: true });
    this.titleTicket(Y.charName(c.id) + ' · '+ (focus ? sk.name : '技能图鉴'), PAD + 47, 11, toggleX - PAD - 55, 20);
    this.button('demo-focus', focus ? '收起' : '放大', toggleX, 9, 78, 36, () => { inf.focus = !focus; },
      { icon: focus ? 'collapse' : 'expand', size: 12.5, radius: 6, flat: true });
    this.skillModeToggle(modeX, 9, 165, 36);

    if (focus) {
      this.drawSkillReplay(PAD, top, span, bottom, view, replay, sk);
      return;
    }
    const railH = 36, kw = span / keys.length;
    this.rect(PAD, top, span, railH, '#122335', 6, C.hair);
    keys.forEach((id, i) => {
      const s = Y.SKILLS[id], selected = id === inf.id, x = PAD + i * kw, bid = 'skill-guide-' + id;
      if (i) this.rect(x, top + 8, 1, 20, '#30475c', 0);
      if (selected || this.isPressed(bid)) {
        this.rect(x + 3, top + 3, kw - 6, railH - 6, selected ? this.alpha(s.color, .13) : '#2b475e', 4);
        if (selected) this.rect(x + 12, top + railH - 2, kw - 24, 2, s.color, 1);
      }
      this.icon(id, x + 20, top + railH / 2, 19, selected ? s.color : C.dim);
      this.text(s.name, x + 37, top + railH / 2, 13, selected ? C.text : C.sub, selected ? 800 : 650, 'left', kw - 44);
      this.buttons.push({ id: bid, x, y: top, w: kw, h: railH, onClick: () => {
        if (id === inf.id) return;
        inf.id = id;
        inf.time = 0;
        this.scroll['skill-info'] = 0;
      } });
    });

    const bodyY = top + railH + 10, stacked = H > W * .7;
    const columnW = Y.clamp(Math.round(span * .305), 221, 310);
    const rw = stacked ? span : columnW, rx = stacked ? PAD : W - PAD - rw;
    const replayBottom = stacked ? Math.min(bodyY + 94 + (span - 2) / view.aspect, bottom - 158) : bottom;
    this.drawSkillReplay(PAD, bodyY, stacked ? span : rx - PAD - 14, replayBottom, view, replay, sk);

    const detailsY = stacked ? replayBottom + 10 : bodyY, controlsY = bottom - 34, detailsX = rx + 13;
    const titleY = detailsY + (stacked ? 20 : 22);
    this.rect(rx, detailsY, rw, controlsY - detailsY - 7, this.grad(rx, detailsY, rx + rw, controlsY, [[0,'#20364b'],[1,REPLAY_PAPER]]), 8, C.line);
    this.rect(rx, detailsY + 10, 2, controlsY - detailsY - 28, this.alpha(sk.color,.5), 1);
    this.icon(inf.id, detailsX + 12, titleY, 23, sk.color);
    this.text(sk.name, detailsX + 33, titleY, 21, C.text, 850, 'left', rw - 60);
    const meta = sk.passive ? '被动技能' : '主动技能 · ' + sk.cost + ' 能量' + (sk.preServePlacement ? ' · 发球前可布置' : '');
    const metaY = stacked ? titleY : detailsY + 45, proseY = detailsY + (stacked ? 43 : 66);
    if (stacked) this.text(meta, rx + rw - 13, metaY, 12.8, sk.color, 750, 'right', rw * .52);
    else this.text(meta, detailsX, metaY, 11.8, sk.color, 750, 'left', rw - 28);
    this.rect(detailsX, proseY - 8, rw - 26, 1, C.hair, 0);
    this.skillProse('skill-info', sk.prose, detailsX, proseY, rw - 29, controlsY - proseY - 14, { size: 14.5, lead: 22 });

    const canTry = a.canTrySkill(), forms = inf.id === 'jihui', botany = inf.id === 'luchao';
    const tryWidth = forms || botany ? Math.round((rw - 7) * .53) : rw;
    this.button('skill-try', canTry ? '试招' : a.inGame() ? '对局后可试招' : '赛前准备中', rx, controlsY, tryWidth, 34,
      () => a.trySkill(inf.id,inf.mode), { primary: true, disabled: !canTry, icon: 'target', size: 12.5, radius: 7 });
    if (botany || forms) this.button(botany ? 'skill-tab-botany' : 'skill-tab-performance', botany ? '十种配方' : '形态图鉴',
      rx + tryWidth + 7, controlsY, rw - tryWidth - 7, 34, () => {
        inf.tab = botany ? 'botany' : 'performance';
        if (forms) this.scroll['market-form-detail'] = 0;
      }, { icon: 'book', size: 12, radius: 7 });
  };

  P.controlsGuide = function () {
    const a=this.app,W=this.W,H=this.H;
    this.header('操作与球路','',()=>a.show(a.controlsGuideBack||'ai'));
    const cols=3,gap=12,cw=(W-2*PAD-gap*2)/cols,top=68,ch=H-154;
    const cards=[
      ['01','左手走位，右手出拍','方向键可滑动换向；摇杆轻推微调、推远加速。支持移动、起跳和击球同时操作。','站稳回位恢复体力，少做无效起跳。'],
      ['02','同一拍，也能打出长短','点按模式立即起拍；划动模式上划打深、下划收短，松手挥拍。收短进攻会适当收力，按击球高度与距离选择可过网的近点。','高点靠网可压得更近；后场低点先稳稳过网。'],
      ['03','先看站位，再决定变招','2D 引拍早期可补按另一击球键变拍一次。技能拖动选方向，松手释放；二段再次按原键。','变拍保留原起拍时间，触球与收招仍需完成。']
    ];
    cards.forEach(([n,title,body,tip],i)=>{const x=PAD+i*(cw+gap);this.card(x,top,cw,ch,{accent:[C.cyan,C.gold,C.green][i]});this.chip(n,x+16,top+24,[C.cyan,C.gold,C.green][i],{size:12});const titleH=this.lines(title,cw-32,17,800).length*24,bodyH=this.lines(body,cw-32,13).length*21,content=titleH+bodyH+90;
      this.scrollArea('control-card-'+i,x+16,top+49,cw-34,ch-62,content,yy=>{this.wrap(title,x+16,yy+12,cw-34,17,C.text,24,2,800);const by=yy+titleH+25;this.wrap(body,x+16,by,cw-34,13,C.sub,21);this.wrap(tip,x+16,by+bodyH+16,cw-34,11.5,C.gold,18);});
    });
    this.seg('guide-shot',PAD,H-66,270,40,[['tap','点按即挥拍'],['swipe','划动控落点']],a.settings.shotControl||'tap',v=>{a.settings.shotControl=v;a.saveSettings();a.ui.layoutControls();},{size:13});
    this.button('guide-train','进入羽球课堂',W-PAD-200,H-66,200,42,()=>{
      a.academyTab='core';a.academyPick=null;a.openAcademy('controlsGuide');
    },{primary:true,icon:'book',size:15});
  };
};
