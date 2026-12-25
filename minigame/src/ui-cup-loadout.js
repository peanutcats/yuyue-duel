'use strict';
const art = require('./cup-gallery-art');
const illustration = require('./cup-illustrations');

module.exports = function install(UI, C, PAD, layout) {
  UI.prototype.cupLoadout = function (run) {
    const Y = this.YY, R = Y.CupTrial, K = R.kit, a = this.app;
    const { x, y, left, rx, right, h, foot, w } = layout(this, PAD);
    const modern = R.evolution.current(run), build = R.buildOf(run), state = K.status(run);
    const editable = K.editable(run), inv = K.inventory(run), ar = R.archetypes;
    const cards = modern ? [...build.cards] : inv.filter(id => state.deck[id]);
    const active = cards.filter(id => K.spec(id)?.active);
    const seals = R.relics.seals(run), sets = R.relics.combos(run);
    sets.sort((a,b) => Number(b.active)-Number(a.active) || Number(!!b.count)-Number(!!a.count) || a.missing.length-b.missing.length);
    if (this.work?.run !== run) this.work = { run, tab:'cards', undo:[] };
    const ui = this.work, signature = JSON.stringify([inv,state.deck]);
    if (ui.signature !== signature) {
      // An intervening reward or dealer loss invalidates undo snapshots.
      const inventory = JSON.stringify(inv);
      if (inventory !== ui.inventory) ui.undo = [];
      ui.inventory = inventory;
      ui.signature = signature;
      ui.routes = Object.fromEntries(Object.keys(K.tactics).map(k => [k,K.route(run,k)]));
    }
    const choices = Object.keys(ui.routes).filter(id => ui.routes[id]);
    const book = ui.tab === 'book', combos = ui.tab === 'sets', draw = () => a.requestDraw();
    const short = tag => ar[tag].short;
    const describe = id => R.describe(id,run);
    const button = (id,label,x,y,w,h,onClick) => this.buttons.push({id,label,x,y,w,h,onClick});
    const inspect = info => { ui.info = info; draw(); };
    const select = (tab,id) => {
      ui.reveal = ui.tab !== tab || !id;
      ui.tab = tab;
      if (tab==='sets') ui.combo = id;
      else ui.pick = id;
      inspect(null);
    };
    const commit = (deck,k,undo=false) => {
      if (!K.change(run,deck,k)) return;
      if (!undo) {
        ui.undo.push({deck:state.deck,k:state.active});
        if (ui.undo.length>20) ui.undo.shift();
      }
      Y.Profile.save(); draw();
    };

    // Skills and earned medals remain accessible from every tab.
    this.header('本届构筑','',() => a.back('tournament'));
    const spacing = Math.min(43,(this.capL-PAD-180)/Math.max(1,build.skills.length+seals.length));
    let hx = this.capL - spacing*(build.skills.length+seals.length);
    const subtitle = modern ? Y.charName(run.hero) : '容量 '+state.spent+'/10';
    if (hx>PAD+226) this.text(subtitle,PAD+172,28,12.5,C.sub,800,'left',hx-PAD-176);
    const labelSeals = seals.length && hx>PAD+352;
    if (labelSeals) hx-=64;
    if (build.skills.length && hx>PAD+300) this.text('技能',hx-7,28,11.5,C.sub,750,'right');
    build.skills.forEach(id => {
      const s = Math.min(32,spacing-3);
      this.skillIconTile(id,hx+spacing/2,28,s);
      button('cup-load-skill-'+id,Y.SKILLS[id].name,hx,8,spacing,40,()=>inspect({skill:id}));
      hx+=spacing;
    });
    if (labelSeals) { this.text('馆主徽章',hx+58,28,11.5,C.goldHi,750,'right'); hx+=64; }
    seals.forEach(b => {
      const key = Object.keys(b.stats)[0];
      art.medal(this,hx+spacing/2,28,Math.min(15,spacing*.38),
        key||'final');
      button('cup-seal-'+b.round,b.name,hx,8,spacing,40,()=>inspect({badge:b}));
      hx+=spacing;
    });

    const tabs = [
      ['cards','卡牌',cards.length,'cards'],
      modern ? ['active','主动',active.length,'bolt'] : ['bench','备选',state.reserve.length,'shield'],
      ...(sets.length ? [['sets','组合',sets.filter(s=>s.active).length,'spark']] : []),
      ['book','战术',choices.length,'trophy']
    ];
    this.rect(x,y,left,35,'#0a192b',8,'#24415a',1);
    tabs.forEach(([id,label,count,icon],i) => {
      const bw=(left-4)/tabs.length, bx=x+2+bw*i, on=ui.tab===id;
      const col=on?C.goldHi:C.sub, full=label+' '+count;
      if (on) {
        this.rect(bx,y+2,bw,31,this.grad(bx,y,bx,y+35,[[0,'#483924'],[1,'#292724']]),6,'#a3824d',1);
        this.rect(bx+bw*.18,y+32,bw*.64,2,C.goldHi,1);
      }
      const size = bw<80?11.5:13, iw = bw > this.measure(full,size,800)+31 ? 18:0;
      if (iw) this.icon(icon,bx+(bw-this.measure(full,size,800)-iw)/2+6,y+17,13,col);
      this.text(full,bx+(bw+iw)/2,y+18,size,col,850,'center',bw-5-iw);
      button('cup-load-'+id,full,bx,y,bw,35,()=>select(id));
    });

    const rows = combos ? sets : book ? [...choices,...Object.keys(ui.routes).filter(id=>!ui.routes[id])].map(id=>K.tactics[id])
      : (ui.tab==='active'?active:ui.tab==='bench'?state.reserve:cards).map(describe);
    const pick = combos ? ui.combo : ui.pick;
    const current = rows.find(c=>c.id===pick) || (book && rows.find(c=>c.id===state.active)) || rows[0];
    const gy=y+43, gh=h-43, wide=combos||book, gap=8;
    const cols=wide?2:Math.max(3,Math.min(5,Math.floor((left+gap)/97)));
    const cw=(left-4+gap)/cols-gap;
    const perPage = wide ? Math.max(2,Math.floor((gh+gap)/69)) : Math.max(1,Math.floor((gh+gap)/94));
    const ch = Math.min(wide?86:cw*1.35,(gh-4+gap)/perPage-gap);
    const crest = item => ({group:combos?'combo':'tactic',id:item.id});
    if (!rows.length) {
      this.cupStadium('arena',x,gy,left,gh,C.cyan,{left:.54});
      const size = Math.min(96,gh*.51);
      this.cupDeck(x+left*.5-3,gy+gh*.40,size*.78,size);
      const msg = ui.tab==='bench'?'卸下的卡会放在这里':ui.tab==='active'?'尚未获得主动卡':R.pending(run)?'返回选牌，加入第一张卡':'赢下比赛后可选取卡牌';
      this.text(msg,x+left/2,gy+gh*.83,13.5,C.text,800,'center',left-18);
    }
    const scrollId='cup-load-list-'+ui.tab;
    const step=ch+gap;
    if (ui.reveal) {
      const row=Math.floor(rows.indexOf(current)/cols);
      this.scroll[scrollId]=Math.max(0,row*step);
      if(this.scrollVel)this.scrollVel[scrollId]=0;
      ui.reveal=false;
    }
    this.scrollArea(scrollId,x,gy,left,gh,Math.ceil(rows.length/cols)*step-gap+4,top=>{
      rows.forEach((item,i)=>{
        const bx=x+2+(i%cols)*(cw+gap), by=top+2+Math.floor(i/cols)*step;
        if (by+ch<=gy || by>=gy+gh) return;
        const sel=current===item&&!ui.info;
        if (wide) {
          const enabled=book?state.active===item.id:item.active;
          const tone=enabled?C.green:(book?ui.routes[item.id]:item.count)?C.goldHi:C.sub;
          const bw=art.banner(this,crest(item),bx,by,cw,ch,tone);
          art.frame(this,bx,by,cw,ch,tone,sel);
          const lx=bx+bw*.94, lw=bx+cw-lx-6;
          this.text(item.name,lx,by+ch*.33,Math.min(14,lw/(item.name.length*1.08)),sel?C.goldHi:C.text,850,'left',lw);
          if (book) {
            const need=[...new Set(item.schools)].map(short).join(' + ');
            this.text(enabled?'已启用':ui.routes[item.id]?'可启用':need,lx,by+ch*.69,11.5,tone,750,'left',lw);
          } else {
            const n=item.ids.length, seg=(lw-36)/n;
            for(let j=0;j<n;j++)this.rect(lx+j*seg,by+ch*.69-2,seg-3,4,j<item.count?tone:'#47617a',2);
            this.text(item.count+'/'+n,bx+cw-9,by+ch*.69,12,tone,850,'right');
          }
        } else {
          const tag=state.deck[item.id]||item.tags[0];
          art.cardFace(this,item,bx,by,cw,ch,sel,item.active?{icon:'bolt',color:C.green}:ar[tag]);
        }
        button((combos?'cup-combo-':'cup-load-item-')+item.id,item.name,bx,by,cw,ch,()=>select(ui.tab,item.id));
      });
    },{bleed:1,fade:false});

    // The title and actions stay fixed. Only contents exceeding the available height scroll.
    const tx=rx+14, tw=right-28, blocks=[], actions=[];
    const fs = right<300?13:14.5, leading=fs*1.48;
    let title, meta, hero, tone=C.goldHi;
    const paragraph=(s,col=C.text,size=fs)=>{
      if (!s) return;
      const lines=this.lines(s,tw-2,size,650),lh=size===fs?leading:size*1.46;
      blocks.push({h:lines.length*lh+8,paint:top=>lines.forEach((line,i)=>this.text(line,tx,top+(i+.5)*lh,size,col,650,'left'))});
    };
    const action=(id,label,fn,disabled=false)=>actions.push({id,label,fn,disabled});
    const info=ui.info;
    const detailCard=(item,tag)=>{
      title=item.name; tone=item.roleColor||ar[tag]?.color||C.goldHi;
      meta=[item.role,item.kind,tag&&short(tag),!modern&&item.price?item.price+' 点':''].filter(Boolean).join(' · ');
      hero=item;
      if(item.benefit && item.cost){
        paragraph(item.benefit,'#bcf6d4');
        paragraph('代价  '+item.cost,'#ffaf9c');
      } else paragraph(item.desc);
    };
    if (info?.badge) {
      const b=info.badge;
      title=b.name; meta='第 '+b.round+' 关 · '+b.source;
      hero={group:'seal',id:Object.keys(b.stats)[0]||'final'}; paragraph(b.effect);
    } else if (info?.tag) {
      const t=info.tag, count=state.counts[t];
      title=short(t)+'共鸣'; meta=count>=2?'已激活 · '+count+' 张':'还差 '+(2-count)+' 张';
      hero={group:'school',id:t}; tone=ar[t].color; paragraph(K.resonance[t]);
      paragraph(Object.keys(state.deck).filter(id=>state.deck[id]===t).map(id=>describe(id).name).join('、'),C.sub,12.5);
    } else if (info?.piece) {
      const c=describe(info.piece);
      detailCard(c,state.deck[c.id]||c.tags[0]);
    } else if (info?.skill || !current) {
      const skill=info?.skill||build.skills[0], sk=Y.SKILLS[skill];
      if(sk){
        title=sk.name; meta=(skill===run.build.starter?'首发技能':'已学技能')+(sk.cost?' · 消耗 '+sk.cost+' 点能量':'');
        hero=describe('learn:'+skill); tone=C.cyan; paragraph(R.skillText(skill));
      } else {
        title='流派共鸣'; meta='同系两张激活'; hero={group:'seal',id:'final'};
        paragraph('选择下方流派，查看共鸣效果。');
      }
    } else if (combos) {
      title=current.name; hero=crest(current); tone=current.active?C.green:C.goldHi;
      meta=current.active?'组合已生效':'还差 '+current.missing.length+' 张';
      paragraph(current.effect);
      const n=current.ids.length, mw=Math.min(92,(tw-6*(n-1))/n), mh=Math.min(92,Math.max(61,h*.31));
      blocks.push({h:mh+5,paint:top=>current.ids.forEach((id,i)=>{
        const item=describe(id), bx=tx+i*(mw+6);
        art.cardFace(this,item,bx,top+2,mw,mh,false,null,!current.missing.includes(id));
        button('cup-piece-'+id,item.name,bx,top+2,mw,mh,()=>inspect({piece:id}));
      })});
    } else if (book) {
      const id=current.id, plan=ui.routes[id], on=state.active===id, ready=state.moves.includes(id);
      const n=K.size(run), [t,u]=current.schools;
      title=current.name; hero=crest(current); tone=on?C.green:ar[t].color;
      meta=t===u?short(t)+' × '+n:short(t)+' + '+short(u)+(n===4?' 各 2 张':' 共 3 张');
      if (on) meta+=' · 已启用';
      paragraph(current.effect+'每分一次。');
      const cores=K.coresFor(run,current), keys=inv.filter(id=>cores.includes(K.key(id)));
      const keyNames=keys.length?keys:cores;
      paragraph((keys.length?'已有关键牌  ':'关键牌任选一张  ')+keyNames.map(k=>describe(k).name).join('、'),keys.length?C.green:C.goldHi,12.5);
      if (plan&&!on&&(!modern||!ready)) {
        const changed=Object.keys(plan.deck).filter(id=>state.deck[id]!==plan.deck[id]);
        paragraph(modern?'启用时调整  '+changed.map(k=>describe(k).name+' → '+short(plan.deck[k])).join('、'):
          '配装 '+plan.spent+' 点  '+Object.keys(plan.deck).map(k=>describe(k).name).join('、'),C.sub,12.5);
      }
      if (!modern||ready&&!on) action('cup-tactic-select',on?'已启用':'启用战术',()=>commit(state.deck,id),!ready||on);
      if (!modern||(!ready&&plan)) action('cup-tactic-fit',modern?'调整流派并启用':'只装这'+n+'张',()=>commit(modern?{...state.deck,...plan.deck}:plan.deck,id),!plan);
    } else {
      const id=current.id, equipped=state.deck[id];
      const tag=equipped||(ui.tag?.id===id?ui.tag.tag:current.tags[0]);
      detailCard(current,tag);
      const alt=current.tags.find(t=>t!==tag), flip={...state.deck,[id]:alt};
      if (!modern) {
        const next={...state.deck};
        if(equipped)delete next[id];else next[id]=tag;
        const after=K.status(run,next), able=K.valid(run,next);
        paragraph((equipped?'卸下后':'装上后')+'容量 '+after.spent+'/10'+(after.active!==state.active?' · '+(after.move?.name||'失去战术'):''),able?C.green:C.orange,12.5);
        action('cup-equip',equipped?'卸到备选':able?'装上 · '+short(tag):after.spent>10?'还差 '+(after.spent-10)+' 点':'已装备进阶卡',()=>commit(next),!able);
      }
      if (alt) {
        const after=K.status(run,flip);
        if (equipped && after.active!==state.active) paragraph('转为'+short(alt)+'后'+(after.move?'启用「'+after.move.name+'」':'失去当前战术'),C.orange,12.5);
        action('cup-tag','转为'+short(alt),()=>{if(equipped)commit(flip);else{ui.tag={id,tag:alt};draw();}});
      }
      for (const s of sets.filter(s=>s.ids.includes(id))) {
        const col=s.active?C.green:C.goldHi;
        const missing=s.missing.map(k=>describe(k).name).join('、');
        const rows=missing?this.lines('缺少  '+missing,tw-27,11.5,650):[];
        const height=34+rows.length*16;
        blocks.push({h:height+6,paint:top=>{
          this.rect(tx,top,tw,height,this.alpha(col,.06),7,this.alpha(col,.34),1);
          illustration.draw(this,{group:'combo',id:s.id},tx+14,top+17,20);
          this.text(s.name,tx+27,top+17,13,col,800);
          this.text(s.active?'已生效':s.count+' / '+s.ids.length,tx+tw-25,top+17,12,col,800,'right');
          this.icon('next',tx+tw-12,top+17,11,col);
          rows.forEach((line,i)=>this.text(line,tx+12,top+37+i*16,11.5,C.sub,650));
          button('cup-related-'+s.id,s.name,tx,top,tw,height,()=>select('sets',s.id));
        }});
      }
    }
    if (info) action('cup-detail-back','返回'+(combos?'组合':book?'战术':'卡牌'),()=>inspect(null));
    const head=Math.min(98,Math.max(59,h*.30));
    this.rect(rx,y,right,h,this.grad(rx,y,rx+right,y+h,[[0,'#142b42'],[1,'#071420']]),10,'#36536b',1);
    const bw=art.banner(this,hero,rx,y,right,head,tone,true);
    const titleW=right-bw*.92-18;
    this.text(title,tx,y+head*.36,Math.min(23,Math.max(15,titleW/title.length)),C.text,900,'left',titleW);
    this.text(meta,tx,y+head*.73,Math.min(13,titleW/meta.length*1.15),tone,800,'left',titleW);
    this.rect(rx+4,y+head-1,right-8,1.5,this.grad(rx,y,rx+right,y,[[0,tone],[1,this.alpha(tone,.04)]]),1);
    const ah=actions.length?46:0;
    const body=y+head+11, available=y+h-body-ah-6;
    const key=info?.skill||info?.piece||info?.tag||info?.badge?.name||current?.id||'start';
    this.scrollArea('cup-detail-'+ui.tab+'-'+key,tx,body,tw,available,blocks.reduce((sum,b)=>sum+b.h,0)-4,top=>{
      for(const b of blocks){b.paint(top);top+=b.h;}
    },{fade:false});
    actions.forEach(({id,label,fn,disabled},i)=>{
      const width=(tw+8)/actions.length-8;
      this.button(id,label,tx+i*(width+8),y+h-42,width,33,fn,{primary:!i&&!info,disabled:disabled||!editable&&!info,size:12.5});
    });

    const canSwitch=R.canSetIntent(run), undo=editable&&ui.undo.length;
    const end=x+w, doneW=w>700?122:96;
    const controls=(canSwitch?83:0)+(undo?49:0);
    const stepW=Math.min(99,(end-x-doneW-controls-6)/5);
    R.intents.forEach((tag,i)=>{
      const n=state.counts[tag],col=ar[tag].color,bx=x+i*stepW,lit=n>=2;
      const bw=stepW-5, iw=bw>=70?21:0;
      this.rect(bx,foot,bw,41,lit?this.alpha(col,.16):'#0c1c2d',7,info?.tag===tag?C.goldHi:this.alpha(col,lit?.8:.33),1);
      if(iw)illustration.draw(this,{group:'school',id:tag},bx+14,foot+20,21);
      this.text(short(tag)+' '+n,bx+(bw+iw)/2,foot+20,bw<60?10.5:12.5,lit?col:C.sub,800,'center',bw-iw-3);
      if(lit)this.rect(bx+7,foot+38,bw-14,2,col,1);
      button('cup-syn-'+tag,short(tag),bx,foot,bw,41,()=>inspect({tag}));
    });
    if(undo)this.button('cup-undo','',end-doneW-controls,foot,41,41,()=>{
      const prev=ui.undo.pop(); if(prev)commit(prev.deck,prev.k,true);
    },{icon:'retry',ariaLabel:'撤销'});
    if(canSwitch)this.button('cup-intent-switch','切换偏好',end-doneW-83,foot,75,41,()=>{
      this.cupIntentOpen=run;this.cupIntentAt=this.now;draw();
    },{size:12});
    const destination=R.pending(run)?'返回选牌':R.relics.offer(run)?'返回黑市':'返回赛程';
    this.button(combos?'cup-combo-back':'cup-load-done',destination,end-doneW,foot,doneW,41,()=>a.back('tournament'),{primary:true,size:13});
    if(canSwitch&&this.cupIntentOpen===run)this.drawCupIntentSwitch(run);
  };
};
