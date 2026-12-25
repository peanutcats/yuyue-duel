'use strict';
const { TRIAL_STYLE, PLAN } = require('./ui-cup-cards');
const { amuletBonus } = require('./cup-rules');
const STAT_ROWS=[['力量','power',false],['移速','move',false],['启动','accel',false],['控球','control',false],['够球','reach',false],['体耗','stamCost',true]];
const STAT_NAME={power:'力量',move:'移速',accel:'启动',control:'控球',reach:'够球',jump:'起跳',stamCost:'体耗',regen:'恢复'};
const footworkText=s=>s.footwork?'移速与启动 +'+s.footwork+'%':'';
const ACT_TONE=['#9ee4b8','#86dcff','#ffcf76'];
/** 场馆/馆主给对手的属性加成，压成「启动 +15%」小胶囊 */
function rivalPills(stats){
  const out=[];
  for(const [k,v] of Object.entries(stats||{})){
    if(!STAT_NAME[k]||v===1)continue;
    const pct=Math.round((v-1)*100);
    out.push(STAT_NAME[k]+(pct>0?' +':' ')+pct+'%');
  }
  return out;
}
module.exports=function install(UI,C,PAD,layout){
  const P=UI.prototype;
  require('./ui-cup-loadout')(UI,C,PAD,layout);
  require('./ui-cup-night')(UI,C,PAD,layout);
  P.cupActiveSlots=function(m){
    const powers=m?.cupRules?.powers;
    if(!powers)return [];
    const list=powers.available();
    if(!list.length)return [];
    // Page long inventories instead of shrinking or overlapping tap regions.
    const max=Math.max(2,Math.min(4,Math.floor((this.W*.40-PAD)/60)));
    const paged=list.length>max,size=paged?max-1:max;
    const page=Math.floor(Math.max(0,list.indexOf(powers.selected))/size);
    const batch=list.slice(page*size,(page+1)*size);
    if(paged)batch.push(null);
    const r=23,cy=Math.max(92,this.H-186);
    return batch.map((id,i)=>{
      const cx=PAD+26+i*60;
      return {id,cx,cy,r,x:cx-r-5,y:cy-r-5,w:56,h:66,next:list[(page+1)*size]||list[0],page:page+1,pages:Math.ceil(list.length/size)};
    });
  };
  P.cupActiveHUD=function(m){
    const powers=m.cupRules.powers, slots=this.cupActiveSlots(m);
    if(!slots.length)return;
    const E=this.YY.CupTrial.evolution, keyboard=this.P.web?.usesKeyboard(), g=this.g;
    for(const slot of slots){
      const {id,cx,cy,r}=slot;
      if(!id){
        this.button('cup-cast-next',slot.page+'/'+slot.pages+' ›',slot.x+2,cy-20,52,40,()=>{
          powers.selected=slot.next;this.app.requestDraw();
        },{radius:17,size:12});
        continue;
      }
      const card=this.YY.CupTrial.describe(id,m.tournament.run), left=powers.left(id), ready=!left;
      const tierCol=E.colors[card.tier]||C.goldHi, tone=ready?tierCol:'#8fa8b8';
      const selected=keyboard&&powers.selected===id;
      g.save();
      if(!ready)g.globalAlpha*=.72;
      const rect=this.screenRect(slot);
      if(this.app.R.nativeMotion?.shuttles?.some(s=>s.x+s.r>=rect.x&&s.x-s.r<=rect.x+rect.w&&
        s.y+s.r>=rect.y&&s.y-s.r<=rect.y+rect.h))g.globalAlpha*=.2;
      // Circular face matching skill buttons
      const bg=this.grad(cx,cy-r,cx,cy+r,[[0,ready?'rgba(24,44,64,.90)':'rgba(14,26,38,.86)'],[1,ready?'rgba(8,19,32,.96)':'rgba(7,14,24,.94)']]);
      this.circle(cx,cy,r,bg,this.alpha(tone,ready?.85:.42),1.5);
      // Outer progress / cooldown ring
      this.circle(cx,cy,r+3.5,null,'#11212ee6',4.5);
      if(ready){
        g.save();g.globalAlpha*=.48+.24*Math.sin(this.now*5.6);
        this.circle(cx,cy,r+6.2,null,selected?'#fff1ad':this.alpha(tierCol,.85),1.8);
        g.restore();
      }
      const ratio=ready?1:Math.max(0,1-left/card.cd);
      g.lineCap='round';g.beginPath();
      g.arc(cx,cy,r+3.5,-Math.PI/2,-Math.PI/2+Math.PI*2*ratio);
      g.strokeStyle=ready?tierCol:'#7ba1b8';g.lineWidth=ready?3.2:2.4;g.stroke();g.lineCap='butt';
      // Card icon & short title inside circle
      require('./cup-illustrations').draw(this,card,cx,cy-6,21);
      this.text(card.name,cx,cy+9.5,9.5,C.text,850,'center',r*1.72);
      // Bottom caption pill matching skill buttons
      const tag=left?left+'s':(selected?'Q·':'')+(card.temporary?'单场':card.cd?'就绪':'一次');
      const pw=Math.min(r*2.15,Math.max(32,this.measure(tag,9.5,800)+10)), py=cy+r*.92;
      const pbg=left?'#132b38':card.cd?'#1c3f52':'#ffdb69';
      const pfg=left?'#c5e2ee':card.cd?'#e8fbff':'#332310';
      const pbd=left?'#587c91':card.cd?tierCol:'#fff1ad';
      this.rect(cx-pw/2,py-6.5,pw,13,pbg,6.5,pbd,1);
      this.text(tag,cx,py+.2,9.5,pfg,850,'center',pw-5);
      g.restore();
      this.buttons.push({id:'cup-cast-'+id,label:'释放'+card.name,x:slot.x,y:slot.y,w:slot.w,h:slot.h,disabled:!ready,onClick:()=>this.app.playCupCard(false,id)});
    }
  };
  P.cupOdds=function(){
    const R=this.YY.CupTrial,E=R.evolution,modern=R.relics.current(this.YY.Profile.d.tournament.run);
    this.openDialog({title:'抽取概率 · 每个随机牌位',icon:'cards',bodyHeight:Math.min(196,this.H-this.capB-141),
      drawBody:(x,y,w,h)=>{
        const line=(h-27)/8;
        for(let i=-1;i<7;i++){
          const ty=y+(i+1.5)*line,col=E.colors[i]||C.sub;
          this.text(i<0?'品质':E.tiers[i],x+9,ty,11.5,col,800);
          for(let j=0;j<2;j++)this.text(i<0?['胜场','藏宝室'][j]:((modern&&j?R.relics.vault:E.odds[j])[i]/100)+'%',x+w*(.58+j*.39),ty,11.5,col,800,'right');
        }
        this.text(modern?'学招独立。缺 3 / 2 / 1 张，同档权重 ×3 / 6 / 12。冠军保底传说。':'学招位单独发放。同手不重复，同档抽空时向下补位。',x+4,y+h-8,10.5,C.sub,650,'left',w-8);
      },action:'知道了',cancel:'返回',submit:()=>{}});
  };
  P.cupVaultPurchase=function(run,round,x,y,w){
    const R=this.YY.CupTrial,cost=R.starCosts.vault;
    this.button('cup-star-vault',cost+'星开门 · 余'+R.starBalance(run),x,y,w,41,
      ()=>this.app.spendCupStars(run,round,'vault'),{size:12,color:C.goldHi,disabled:!R.canSpendStars(run,round,'vault')});
  };
  function synergyCountsOf(R,run){
    if(!R.synergies)return {};
    return Object.fromEntries(R.synergies(run).map(s=>[s.id,s.count]));
  }
  function boostTagsFor(R,counts,cardId){
    const out=new Set();if(!R.cardTags)return out;
    const tags=R.cardTags(cardId);if(!tags.length)return out;
    for(const t of tags){const n=counts[t]||0;if(n===1||n===3)out.add(t);}
    return out;
  }
  P.drawTrialScout=function(run,stage,player){
    const a=this.app,Y=this.YY,tone=stage.boss?C.gold:stage.elite?C.orange:C.cyan;
    const box=this.cupModal(520,312,{accent:tone,at:this.cupScoutAt??(this.cupScoutAt=this.now),onScrim:()=>{this.cupTrialScout=false;a.requestDraw();}});
    const {x,y,w,h}=box,tx=x+20,tw=w-40;
    this.text(stage.boss?'馆主情报':stage.elite?'精英情报':'对手情报',tx,y+24,18.5,tone,850,'left',tw-54);
    this.button('cup-scout-close','',x+w-44,y+8,34,32,()=>{this.cupTrialScout=false;a.requestDraw();},{icon:'cross',iconSize:15,radius:6,flat:true,ariaLabel:'关闭'});
    this.rect(tx,y+42,tw,1,C.line,0);
    const top=y+52;
    this.rect(tx,top-2,tw,48,'rgba(7,16,28,.56)',7,this.alpha(tone,.32),.95);
    this.circle(tx+26,top+22,24,this.alpha(tone,.12));
    this.roundPortrait(stage.opponent,tx+26,top+22,20,tone,1.8);
    const mechW=stage.mechanic?this.measure(stage.mechanic,11,750)+32:0;
    this.text(player.name+' · '+Y.charName(stage.opponent),tx+56,top+13,15.5,C.text,850,'left',Math.max(90,tw-66-mechW));
    const pills=rivalPills(stage.stats);
    const subInfo=stage.name+' · '+stage.target+' 分'+(pills.length?' · '+pills.slice(0,2).join('  '):'');
    this.text(subInfo,tx+56,top+32,11,C.sub,650,'left',Math.max(90,tw-66-mechW));
    if(stage.mechanic)this.chip(stage.mechanic,tx+tw-6,top+22,tone,{align:'right',size:11,h:22,icon:stage.boss?'trophy':'bolt'});
    const mY=top+54;
    this.inkInset(tx,mY,tw,54,{color:tone,radius:7});
    const mTagW=this.measure('机制',10,850)+10;
    this.rect(tx+10,mY+8,mTagW,16,this.alpha(tone,.18),4,this.alpha(tone,.50),.85);
    this.text('机制',tx+10+mTagW/2,mY+16.3,10,tone,850,'center');
    this.fitWrap(stage.tip||player.style.scout,tx+18+mTagW,mY+11,tw-26-mTagW,38,C.text,{size:12,min:10,weight:650,lead:1.32});
    const cY=mY+61;
    this.inkInset(tx,cY,tw,44,{color:C.green,radius:7});
    const cTagW=this.measure('应对',10,850)+10;
    this.rect(tx+10,cY+8,cTagW,16,this.alpha(C.green,.18),4,this.alpha(C.green,.50),.85);
    this.text('应对',tx+10+cTagW/2,cY+16.3,10,C.green,850,'center');
    this.fitWrap(stage.counter||player.style.scout,tx+18+cTagW,cY+11,tw-26-cTagW,28,'#c8f5dc',{size:11.5,min:10,weight:650,lead:1.28});
    const kit=stage.kit.filter(Boolean),kY=cY+53;
    this.text('携带技能',tx,kY+8,11.5,C.dim,750);
    if(stage.footwork)this.text('幕间提升 · '+footworkText(stage),tx+tw,kY+8,11.5,C.goldHi,800,'right');
    if(!kit.length)this.text('仅使用基础球路',tx+64,kY+8,12,C.sub,650);
    else{
      const kw=(tw-8*(kit.length-1))/kit.length,ky2=kY+21,kh=Math.max(48,y+h-ky2-12);
      kit.forEach((id,i)=>{
        const sk=Y.SKILLS[id],bx=tx+i*(kw+8),col=sk?.color||C.cyan;
        this.rect(bx,ky2,kw,kh,'rgba(8,17,30,.58)',6,this.alpha(col,.38),1);
        this.rect(bx+1,ky2+6,2.6,kh-12,col,1.3);
        this.skillIconTile(id,bx+24,ky2+kh/2,28);
        this.text(sk?.name||id,bx+46,ky2+kh*.34,13,C.text,850,'left',kw-54);
        this.text('消耗 '+(sk?.cost||0)+' 能量',bx+46,ky2+kh*.68,10.5,col,750,'left',kw-54);
      });
    }
  };
  P.cupStarterSkill=function(){
    const a=this.app,Y=this.YY,{hero,starter}=a.cupEntrant(),{x,y,w,h,foot}=layout(this,PAD);
    const format=a.cupRegistrationFormat(),trial=format.id==='trial';
    this.header('首发技能',Y.charName(hero)+(trial?' · 选招与流派偏好':' · 首发主动'),()=>a.back('tournament'));
    const key='starter:'+hero;
    if(this.cupStarterKey!==key){this.cupStarterKey=key;this.cupStarterDealAt=this.now;this.cupStarterPickAt=null;this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.75);}
    const actsH=trial?Math.max(146,h-84):h,acts=Y.char(hero).acts,cw=(w-24)/3;
    const court=format.fixedCourt||a.settings.courtMode;
    acts.forEach((id,i)=>{
      const skill=Y.skillDescription(id,court),bx=x+i*(cw+12),sel=starter===id;
      const card={id:'learn:'+id,name:skill.name,kind:'主动解锁',icon:id,cost:Y.SKILLS[id]?.cost||0,desc:Y.CupTrial.skillText(id)};
      this.cupTrialCard(card,bx,y,cw,actsH,{selected:sel,dim:!sel,pressed:this.isPressed('cup-start-'+id),dealAt:this.cupStarterDealAt,delay:i*.07,index:i,pickAt:sel?this.cupStarterPickAt:null});
      this.buttons.push({id:'cup-start-'+id,label:skill.name,x:bx,y,w:cw,h:actsH,onClick:()=>{if(a.cupStarter!==id){this.cupStarterPickAt=this.now;this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.45);}a.cupStarter=id;}});
    });
    if(trial)this.cupStarterIntents(hero,x,y+actsH+11,w);
    this.text('角色被动 · '+Y.SKILLS[Y.char(hero).passive].name,x+2,foot+20,13,C.sub,700);
    const bw=Math.min(230,w*.34);
    this.button('cup-starter-done','带上'+Y.SKILLS[starter].short,x+w-bw,foot,bw,41,()=>a.back('tournament'),{primary:true,icon:'check',size:15});
  };
  P.cupStarterIntents=function(hero,x,iy,w){
    const a=this.app,Y=this.YY,R=Y.CupTrial,picked=a.cupRegistrationIntent(hero)||'free';
    const still=!!this.P.web?.reducedMotion?.();
    const gap=6,chipW=(w-gap*5)/6,chipH=29,cy=iy+15;
    this.text(a.cupMedal?'勇者模式 · 随机发牌':'选定流派后，同品质的牌更容易抽到这一系。',x+2,iy+4,10.5,a.cupMedal?C.dim:C.goldHi,800,'left',w-4);
    const opts=R.intents.concat(['free']);
    opts.forEach((id,i)=>{
      const ar=id==='free'?null:R.archetypes[id],col=ar?ar.color:C.cyan,sel=picked===id,bx=x+i*(chipW+gap);
      const fill=sel
        ? this.grad(bx,cy,bx+chipW*.7,cy+chipH,[[0,this.alpha(col,.32)],[1,'rgba(11,22,36,.92)']])
        : this.grad(bx,cy,bx,cy+chipH,[[0,'rgba(16,32,48,.82)'],[1,'rgba(8,17,29,.86)']]);
      this.rect(bx,cy,chipW,chipH,fill,7,sel?C.goldHi:this.alpha(col,a.cupMedal?.2:.42),sel?1.6:1);
      if(sel){
        this.rect(bx+5,cy+1,chipW-10,2,col,1);
        if(!still)this.inkSheen(bx,cy,chipW,chipH,{radius:7,period:4.2,alpha:.16});
      }
      const label=id==='free'?(w>560?'自由构筑':'自由'):ar.short;
      const showIcon=ar&&chipW>=76;
      if(showIcon){
        const tw=this.measure(label,11.5,850),ix=bx+chipW/2-tw/2-6;
        require('./cup-illustrations').draw(this,{group:'school',id},ix-2,cy+chipH/2,18);
        this.text(label,ix+9,cy+chipH/2+.5,11.5,sel?C.goldHi:this.alpha(col,a.cupMedal?.4:1),850,'left');
      }else{
        this.text(label,bx+chipW/2,cy+chipH/2+.5,11.5,sel?C.goldHi:this.alpha(col,a.cupMedal?.4:1),850,'center',chipW-6);
      }
      this.buttons.push({id:'cup-intent-'+id,label:id==='free'?'自由构筑':ar.name,x:bx,y:cy,w:chipW,h:chipH,disabled:!!a.cupMedal,onClick:()=>{
        if(a.cupMedal||picked===id)return;a.cupIntent=id;
        if(a.settings.sound!==false)Y.Audio.menu('select');
        this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.35);
      }});
    });
    const noteCol=a.cupMedal?C.dim:picked==='free'?C.cyan:R.archetypes[picked].color;
    const note=a.cupMedal?'勇者模式无法指定流派。'
      :picked==='free'?'不优先抽取特定流派。双流派卡可在构筑页切换归属。'
      :R.archetypes[picked].short+'共鸣 · '+R.kit.resonance[picked];
    const barY=cy+chipH+6,barH=24;
    this.rect(x,barY,w,barH,'rgba(7,16,28,.62)',6,this.alpha(noteCol,.28),.9);
    this.rect(x+1,barY+4,2.6,barH-8,noteCol,1.3);
    const nCol=a.cupMedal?C.sub:picked==='free'?C.sub:noteCol;
    if(this.measure(note,11.5,700)<=w-20)this.text(note,x+11,barY+barH/2+.4,11.5,nCol,700,'left',w-18);
    else this.fitWrap(note,x+11,barY+5,w-18,barH-4,nCol,{size:10.5,min:9,weight:700,lead:1.18});
  };
  P.cupRewards=function(run,b){
    const a=this.app,Y=this.YY,R=Y.CupTrial,n=run.results.length,hand=R.hand(run),gold=R.rewardType(run)==='gold';
    const {x,y,w,h,foot}=b,cw=(w-24)/3,top=y+42,ch=h-44;
    const handKey=run.seed+':'+n+':'+(gold?'g':'n')+':'+hand.join(',');
    if(this.cupHandKey!==handKey&&R.evolution.current(run)){
      const peak=Math.max(...hand.map(R.evolution.tier));
      if(peak>=4&&a.settings.sound!==false)Y.Audio.menu('confirm');
      if(peak>=4)this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+1.7);
    }
    if(this.cupHandKey!==handKey){this.cupHandKey=handKey;this.cupHandDealAt=this.now;this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+(gold?1.1:.85));}
    const dealAge=this.now-(this.cupHandDealAt||0),selected=this.cupRewardPick;
    const id=selected?.run===run&&selected.n===n&&hand.includes(selected.id)?selected.id:null;
    if(gold)this.cupVaultBackdrop(x-6,y-4,w+12,h+10,dealAge);
    const v5=R.evolution.current(run),modern=R.kit.current(run),double=modern&&R.canExtra(run)&&!gold;
    const second=id&&double&&hand.includes(selected.extra)?selected.extra:null;
    const pair=double&&id&&selected.pair;
    let deltas='';
    if(modern){
      const K=R.kit,st=K.status(run);
      if(v5){
        const next=id?K.preview(run,id,second):null;
        const move=next?.newMoves[0],dir=next?.dir;
        const boss=run.format==='trial'&&n<9?R.stage(run,Math.floor(n/3)*3+2):null;
        deltas=n===9?'冠军纪念 · 仅刻入奖杯':pair&&!second?'再选一张，确认后扣 2 星':move?'新战术 · '+K.tactics[move].name:dir?
          R.archetypes[dir].short+' '+st.counts[dir]+' → '+(st.counts[dir]+1)+'   '+(st.counts[dir]===1?'激活共鸣':''):
          (gold?'藏宝室 · 罕见起':'第 '+n+' 胜 · 三选一')+'   '+(boss?'馆主 · '+boss.name:'');
      }else if(n===9)deltas='冠军金卡 · 仅刻入本届奖杯';
      else if(id){
        const probe=handKey+id+second+JSON.stringify(st.deck);
        if(this.cupProbe?.key!==probe){
          const next=K.preview(run,id,second),names=next.newMoves;
          const reserve=next.reserve.map(k=>K.describe(k).name).join('、');
          const result='装配后 '+next.spent+'/10'+(reserve?' · '+reserve+'进备选':'');
          const unlock=names.length?'可组 '+K.tactics[names[0]].name+(names.length>1?' 等'+names.length+'套':''):
            reserve?'可在构筑页换装':next.dir?'计入'+R.archetypes[next.dir].short+' · '+st.counts[next.dir]+'→'+(st.counts[next.dir]+1):'主动不占容量';
          this.cupProbe={key:probe,text:result+'  /  '+unlock};
        }
        deltas=pair&&!second?'再点另一张，确认后扣 2 星':this.cupProbe.text;
      }else deltas=(gold?'藏宝室 · 选金卡':'第 '+n+' 胜 · 选一张')+'    出战 '+st.spent+'/10 · 备选 '+st.reserve.length;
    }
    if(!modern&&id&&R.current(run)&&R.cards[id]?.stats&&!(gold&&n===9)){
      const before=R.loadout(run,{}).stats;
      const after=R.loadout({...run,build:{...run.build,picks:[...run.build.picks,{id}]}},{}).stats;
      const changes=Object.entries(R.cards[id].stats).map(([stat,factor])=>{
        const actual=after[stat]/before[stat];
        if(Math.abs(actual-factor)<.005)return '';
        const pct=Math.round(100*(actual-1));
        return STAT_NAME[stat]+(pct>0?'+':'')+pct+'%';
      }).filter(Boolean);
      if(changes.length)deltas='同类加成会减弱 · 实际 '+changes.join('  ');
    }
    const combos=R.relics.combos(run),relic=combos.length>0;
    const badge=R.relics.seals(run).find(s=>s.round===n);
    const forecast=key=>combos.filter(c=>c.missing.includes(key)).map(c=>{
      const missing=c.missing.filter(k=>k!==key&&k!==id&&k!==second);
      return {...c,missing,next:c.ids.length-missing.length};
    }).sort((a,b)=>a.missing.length-b.missing.length||b.next-a.next)[0];
    if(relic){
      const complete=combos.find(c=>!c.active&&c.missing.every(k=>k===id||k===second));
      if(badge&&!id)deltas='获得「'+badge.name+'」 · '+badge.effect;
      else if(complete&&n<9)deltas=complete.name+' · '+complete.effect;
      else if(!id&&n<9){
        const done=combos.filter(c=>c.active).length,close=combos.filter(c=>c.missing.length===1).length;
        deltas=(gold?'藏宝室':'第 '+n+' 胜')+(done?' · 已集齐 '+done+' 套':'')+(close?' · '+close+' 套只差一张':'');
      }
    }
    if(deltas){
      const rightReserve=v5?(double?Math.min(140,w*.23)+151:158):modern?(double?Math.min(140,w*.23)+86:92):120;
      const maxPillW=Math.max(180,w-rightReserve);
      const padL=gold?28:11,padR=10;
      let dSize=12.5;
      while(dSize>10&&this.measure(deltas,dSize,850)+padL+padR>maxPillW)dSize-=.5;
      const pillW=Math.min(maxPillW,Math.ceil(this.measure(deltas,dSize,850))+padL+padR);
      const pillH=26,pillY=y+2;
      this.rect(x,pillY,pillW,pillH,gold?'rgba(42,32,14,.74)':'rgba(9,20,34,.72)',7,this.alpha(gold?C.goldHi:C.cyan,gold?.55:.28),1);
      if(gold){
        this.cupCrownEmblem(x+14,y+15,18,C.goldHi);
        this.text(deltas,x+padL,y+15.3,dSize,C.goldHi,850,'left',pillW-padL-padR+2);
      }else{
        this.rect(x+1,pillY+5,2.6,pillH-10,C.gold,1.3);
        this.text(deltas,x+padL,y+15.3,dSize,C.goldHi,850,'left',pillW-padL-padR+2);
      }
    }else if(gold){
      this.cupCrownEmblem(x+14,y+15,24,C.goldHi);
      this.text('藏宝室 · 遴选金卡',x+32,y+15,20,C.goldHi,900,'left',w*.54);
    }else{
      this.rect(x+2,y+6,3.2,17,C.cyan,1.6);
      this.text('第 '+n+' '+(run.format==='trial'?'关':'轮')+'胜利 · 三选一',x+12,y+15,19.5,C.text,850,'left',w*.52);
    }
    const counts=synergyCountsOf(R,run);
    const activeSyn=R.synergies?R.synergies(run).filter(s=>s.level>0):[];
    const intent=run.format==='trial'?R.intentOf(run,n):null,owned=R.buildOf(run).cards;
    const guarantee=!gold&&R.guaranteed(run,n,owned);
    const rightChips=[];
    const preview=!modern&&id&&!(gold&&n===9)&&R.cardTags(id).map(t=>R.archetypes[t]).filter(s=>counts[s.id]===1||counts[s.id]===3);
    if(preview?.length){
      for(const ar of preview)rightChips.push({label:'激活 · '+ar.tiers[counts[ar.id]===1?0:1].name,color:ar.color,icon:ar.icon});
    }else if(guarantee)rightChips.push({label:'偏好 · '+R.archetypes[guarantee].short,color:R.archetypes[guarantee].color,icon:R.archetypes[guarantee].icon});
    for(const s of activeSyn)rightChips.push({label:s.short+(s.level===2?' 满阶':' '+s.count+'/4'),color:s.color,icon:s.icon});
    if(modern){
      const wallet=R.cardWallet(run),balance=wallet?R.starBalance(run):0;
      const bw=Math.min(140,w*.23);
      if(double)this.button('cup-extra',pair?'取消多拿':'多拿一张 · 2星',x+w-bw,y,bw,30,()=>{
        this.cupRewardPick={...selected,pair:!pair,extra:null};a.requestDraw();
      },{size:12,color:C.goldHi,disabled:!id});
      if(v5)this.button('cup-odds','概率',x+w-(double?bw+145:145),y+1,52,28,()=>this.cupOdds(),{size:11,radius:6});
      const text=wallet?'余 '+balance+' 星':v5?'全牌生效':gold?'金卡占 3 点':'双标签只计一系';
      const rxEdge=x+w-(double?bw+10:0),rwPill=Math.ceil(this.measure(text,11.5,800))+(wallet?30:16);
      this.rect(rxEdge-rwPill,y+3,rwPill,24,'rgba(8,18,30,.72)',6,this.alpha(C.gold,.42),.9);
      if(wallet){
        this.cupStarIcon(rxEdge-rwPill+11,y+15,5.4,balance>0,{glow:balance>0?.35:0});
        this.text(text,rxEdge-8,y+15.4,11.5,C.goldHi,800,'right',rwPill-24);
      }else{
        this.text(text,rxEdge-rwPill/2,y+15.4,11.5,C.goldHi,800,'center',rwPill-8);
      }
    }else if(rightChips.length){
      let sx=x+w-2;
      for(const ch0 of rightChips.slice(0,2))sx-=this.chip(ch0.label,sx,y+15,ch0.color,{align:'right',size:10.5,h:21,icon:ch0.icon})+6;
    }else{
      const skText='主动 '+R.buildOf(run).skills.length+'/2 · '+Y.kitNames(R.buildOf(run).skills,true);
      this.text(skText,x+w-2,y+15,12,C.cyan,700,'right',w*.42);
    }
    hand.forEach((key,i)=>{
      const bx=x+i*(cw+12),card={...R.describe(key,run)},isSel=id===key||second===key;
      if(!R.current(run)&&run.format!=='trial')card.tags=[];
      if(!modern&&intent){
        const role=R.roles[intent]||{};
        for(const r of ['open','link','close'])if((role[r]||[]).includes(key)){card.role=R.roleNames[r];card.roleColor=R.archetypes[intent].color;break;}
      }
      if(v5&&card.tags?.length)card.direction=R.kit.previewDirection(run,key);
      if(modern&&card.price){
        card.role=card.price+'点';card.roleColor=card.price===3?C.goldHi:C.cyan;
        card.direction=R.kit.previewDirection(run,key);
      }
      if(relic&&n<9)card.combo=forecast(key);
      this.cupTrialCard(card,bx,top,cw,ch,{
        selected:isSel,dim:!!id&&!isSel,pressed:this.isPressed('cup-reward-'+i),
        dealAt:this.cupHandDealAt,delay:(gold?.18:.04)+i*.08+(card.tier>=4?.22:0),index:i,spin:(i-1)*.04,
        pickAt:isSel?selected?.at:null,synergyBoost:modern?null:boostTagsFor(R,counts,key),synergyCounts:counts,
      });
      this.buttons.push({id:'cup-reward-'+i,label:card.name,x:bx,y:top,w:cw,h:ch,onClick:()=>{
        if(pair&&key!==id)this.cupRewardPick={...selected,extra:second===key?null:key};
        else this.cupRewardPick={run,n,id:key,idx:i,at:this.now};this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.45);
        if(a.settings.sound!==false)Y.Audio.menu('select');
      }});
    });
    this.button('cup-withdraw','退赛',x,foot,56,41,()=>a.leaveTournament(),{size:12.5});
    const offerVault=!gold&&n>=4&&R.hasStarWallet(run)&&!R.gate(run,n)?.open;
    const paid=relic,cost=R.relics.price(run);
    const kitX=x+62,kitW=Math.round(w*(paid?.15:offerVault?.15:.22));
    this.button('cup-kit',(paid||offerVault?'构筑':'本届构筑')+' · '+(v5?R.buildOf(run).cards.size:run.build.picks.length),kitX,foot,kitW,41,()=>a.show('cupBuild'),{icon:paid&&kitW<110?null:'cards',size:12});
    const leftRedraw=R.redrawsLeft?R.redrawsLeft(run):(run.build.redraw?0:1),usedHere=R.wasRedrawn?R.wasRedrawn(run,n):run.build.redraw===n;
    const midX=kitX+kitW+8,midW=Math.round(w*(paid?.16:offerVault?.19:.26)),markX=midX+midW+8;
    const markW=paid?Math.max(76,Math.round(w*.15)):0,vaultX=markX+(paid?markW+8:0),vaultW=Math.round(w*.17);
    if(paid){
      const snap=hand.join('|'),balance=Y.Profile.d.tournament.progress.marks;
      this.button('cup-mark-refresh',cost+'羽印换牌',markX,foot,markW,41,()=>this.openDialog({
        title:'使用 '+cost+' 羽印刷新？',icon:'retry',bodyHeight:76,
        body:'当前余额 '+balance+'。本轮下次刷新需 '+(cost+5)+' 羽印，下一关恢复 5 羽印。',
        action:'确认刷新',cancel:'保留原牌',submit:()=>a.cupMarkRefresh(run,n,cost,snap)
      }),{size:11.5,color:C.goldHi,disabled:balance<cost||!!this.P.cupRewardAd?.busy});
    }
    const takeX=offerVault?vaultX+vaultW+8:vaultX,takeW=x+w-takeX;
    if(offerVault)this.cupVaultPurchase(run,n,vaultX,foot,vaultW);
    if(a.cupVideoRollAvailable?.(run)){
      if(!this.activeDialog)a.cupRedrawImpression(run);
      this.button('cup-video-roll','看广告换牌',midX,foot,midW,41,()=>this.openDialog({
        title:'更换当前三张牌？',icon:'retry',bodyHeight:66,
        body:'看完视频可换掉当前三张牌。每届一次。',
        action:'看广告换牌',cancel:'保留原牌',submit:()=>a.claimCupVideoRoll(run)
      }),{size:12,icon:paid&&midW<115?null:'play',disabled:!!this.P.cupRewardAd?.busy});
    }else if(modern)this.button('cup-redraw',leftRedraw?'换牌 · '+leftRedraw+'次':'换牌 · 1星',midX,foot,midW,41,()=>{
      this.cupRewardPick=null;this.cupHandKey=null;a.redrawCupHand(run,n);
    },{icon:paid&&midW<112?null:'retry',size:12,disabled:!R.canRoll(run)});
    else if(gold)this.text(n===9?'冠军金卡 · 刻入奖杯':'金门赐福 · 本届生效',midX+midW/2,foot+20,12,C.goldHi,750,'center',midW);
    else this.button('cup-redraw',usedHere?'本轮已换':leftRedraw>0?'换牌 · '+leftRedraw+'次':'换牌已用',midX,foot,midW,41,()=>{
      this.cupRewardPick=null;this.cupHandKey=null;a.redrawCupHand(run,n);
    },{icon:'retry',size:12.5,disabled:leftRedraw<=0||usedHere});
    const chosenCard=id?R.describe(id,run):null;
    this.button('cup-take',pair?second?'收下两张 · 2星':'再选一张':chosenCard?'确认选择':'选一张卡',takeX,foot,takeW,41,()=>{
      if(chosenCard&&selected){
        const st=TRIAL_STYLE[chosenCard.kind]||TRIAL_STYLE['球路'],bx=x+(selected.idx??1)*(cw+12);
        this.cupFlyFx={x0:bx+cw/2,y0:top+ch*.45,x1:kitX+kitW/2,y1:foot+20,color:chosenCard.roleColor||st.ink,card:chosenCard,at:this.now};
        this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.52);
      }
      this.cupRewardPick=null;a.pickCupReward(run,n,id,second);
    },{icon:'check',size:15,primary:true,disabled:!id||pair&&!second});
    if(this.cupFlyFx&&!this.cupCardFlyFx(this.cupFlyFx))this.cupFlyFx=null;
  };
  P.cupTrialStage=function(run,b){
    const a=this.app,Y=this.YY,R=Y.CupTrial,T=Y.Tournament,view=T.view(run),n=run.results.length,rank=view.rank;
    const {x,y,w,h,left,right,rx,foot}=b,idx=rank?n-1:n,s=view.current.stage;
    const player=view.field[s.opponent],tone=s.boss?C.gold:s.elite?C.orange:C.cyan,by=y+36,bh=h-36;
    const still=!!this.P.web?.reducedMotion?.();
    const actTitle=s.chapter||R.acts[s.act];
    this.text(actTitle,x+2,y+14,19,C.text,850);
    const actW=this.measure(actTitle,19,850);
    this.text('第 '+(idx+1)+' / 9 关',x+actW+12,y+14,12.5,tone,800);
    const activeSyn=R.synergies?R.synergies(run).filter(sy=>sy.level>0):[];
    const progW=Math.min(220,right*.72),progX=x+w-progW;
    const form=!rank&&R.practice(run);
    if(run.blessed&&!n){
      this.text('冠军徽章 · 开局 +'+R.relics.blessing[run.series]+' 能量',x+actW+92,y+14,12,C.goldHi,850,'left',progX-x-actW-98);
    }else if(form){
      const hintX=x+actW+92,ar=R.archetypes[form.id];
      this.text((form.ready?'绝招':'试招')+' · '+form.goal+' ×'+form.target,hintX,y+14,11.5,form.ready?C.goldHi:ar.color,800,'left',progX-hintX-10);
    }else if(activeSyn.length&&w>640){
      const chipX=x+actW+84;
      if(chipX+130<progX)this.chip(activeSyn[0].short+' · '+activeSyn[0].activeTier.name,chipX,y+14,activeSyn[0].color,{size:10.5,h:20,icon:activeSyn[0].icon});
    }
    this.cupProgress(progX,y+14,progW,9,n,rank?-1:n,C.gold);
    this.cupStadium(s.venue,x,by,left,bh,tone,{left:.52});
    const title=rank?(rank===1?(run.build.medal?'勇者通关':'九关夺冠'):'止步第 '+n+' 关'):s.name;
    if(rank===1){
      this.cupRays(x+left*.74,by+bh*.46,Math.min(left,bh)*.62,.24,still?0:this.now*.18,C.goldHi);
      this.cupAward(run.series,x+left*.74,by+bh*.47,Math.min(left*.46,bh*.77),true);
    }else{
      const figLift=still?0:Math.sin(this.now*1.8)*2;
      this.homeFigure(s.opponent,x+left*.50,by+bh*.035+figLift,left*.49,bh*.81);
    }
    const tx=x+18,tw=left*.54;
    const subtitle=(s.boss?'馆主':s.elite?'精英':'常规')+' · '+s.target+' 分';
    this.text(run.loss?.forfeit?'本轮弃权 · 判负':rank?'本届成绩':subtitle,tx,by+bh*.15,12,tone,800,'left',tw);
    if(!rank&&s.footwork)this.text(footworkText(s),tx+this.measure(subtitle,12,800)+9,by+bh*.15,10.5,C.goldHi,800,'left',tw-56);
    this.text(title,tx,by+bh*.33,Math.min(28,tw/5.4),C.text,900,'left',tw);
    this.text(rank?'出战 · '+Y.charName(run.hero):player.name+' · '+Y.charName(s.opponent),tx,by+bh*.49,13,C.sub,700,'left',tw);
    if(!rank){
      // 左侧展示对手关键属性胶囊（不与右侧机制重复），一眼看出威胁维度
      const pills=rivalPills(s.stats);
      if(R.evolution.current(run)&&!s.boss){
        const boss=R.stage(run,s.act*3+2);
        this.text('本幕馆主 · '+boss.name,tx,by+bh*.64,11,C.goldHi,750,'left',tw);
      }else if(pills.length){
        let px0=tx;const py0=by+bh*.64;
        for(const p of pills.slice(0,2)){
          const pw0=this.measure(p,10,800)+12;
          if(px0+pw0>tx+tw+16)break;
          this.rect(px0,py0-9,pw0,18,this.alpha(tone,.16),4,this.alpha(tone,.55),.9);
          this.text(p,px0+pw0/2,py0+.4,10,tone,800,'center');
          px0+=pw0+5;
        }
      }else if(s.energy||s.both){
        const tag=s.both?'双方开局 +'+s.both+'能':'对手开局 +'+s.energy+'能';
        this.chip(tag,tx,by+bh*.64,tone,{size:10,h:19,icon:'bolt'});
      }else if(s.mechanic){
        this.chip(s.mechanic,tx,by+bh*.64,tone,{size:10,h:19,icon:s.boss?'trophy':'bolt'});
      }
    }
    this.rect(tx,by+bh-44,left-36,1,C.line,0);
    if(rank){
      const eliteWins=run.results.filter(([a,b],i)=>a>b&&view.rounds[i].stage.elite).length;
      const perfect=run.results.filter(([,b])=>b===0).length;
      this.text((run.build.medal?'勇者 · ':'')+'精英 '+eliteWins+' 胜  ·  零封 '+perfect+' 场',tx,by+bh-21,12,C.goldHi,750,'left',left-36);
    }else{
      const plan=T.activePlan(run),pSt=PLAN[plan.id]||PLAN.attack;
      const pX=tx,pY=by+bh-38,pW=left-36,pH=32,pPressed=this.isPressed('cup-plan-detail');
      const pBg=pPressed
        ? this.grad(pX,pY,pX+pW,pY+pH,[[0,'rgba(34,56,78,.94)'],[1,'rgba(16,30,48,.96)']])
        : this.grad(pX,pY,pX+pW*.7,pY+pH,[[0,'rgba(22,40,60,.90)'],[1,'rgba(9,19,32,.92)']]);
      this.rect(pX,pY,pW,pH,pBg,7.5,this.alpha(pSt.color,.56),1.15);
      this.rect(pX+1,pY+5,3,pH-10,pSt.color,1.5);
      this.circle(pX+18,pY+pH/2,10.5,this.alpha(pSt.color,.18),this.alpha(pSt.color,.55),.9);
      this.icon(pSt.glyph||'cards',pX+18,pY+pH/2,11.5,pSt.hi);
      const starBal=R.hasStarWallet(run)?R.starBalance(run):null;
      const starTxt=starBal!=null?'余'+starBal+'星':'切换';
      const starW=this.measure(starTxt,10,800)+(starBal!=null?20:10);
      const sbx=pX+pW-starW-18;
      this.rect(sbx,pY+6.5,starW,19,this.alpha(C.gold,starBal>0?.18:.08),4.5,this.alpha(C.gold,starBal>0?.52:.22),.85);
      if(starBal!=null){
        this.cupStarIcon(sbx+9,pY+pH/2,4.4,starBal>0,{glow:starBal>0?.3:0});
        this.text(starTxt,sbx+16,pY+pH/2+.3,10,starBal>0?C.goldHi:C.dim,800,'left');
      }else{
        this.text(starTxt,sbx+starW/2,pY+pH/2+.3,10,C.sub,750,'center');
      }
      this.icon('next',pX+pW-10,pY+pH/2,9,this.alpha(pSt.hi,.85));
      this.text('战术 · '+plan.name,pX+34,pY+pH/2+.3,12,C.text,850,'left',Math.max(60,sbx-pX-40));
      this.buttons.push({id:'cup-plan-detail',label:'战术 · '+plan.name,x:pX,y:pY,w:pW,h:pH,onClick:()=>{this.cupInfo='plan';a.requestDraw();}});
    }
    const pad=14,px=rx+pad,pw=right-2*pad;
    this.kineticBlade(rx,by,right,bh,{slantL:4,accent:tone,accentWidth:2.4,top:'#233f54',bot:'#0f2131'});
    if(rank){
      this.text(rank===1?'羽冠已入柜':'试炼战绩总结',px,by+bh*.13,20,rank===1?C.goldHi:C.text,850);
      const kpiY=by+bh*.26,kpiW=(pw-12)/3,kpiH=44;
      const kpis=[
        ['胜场',run.results.filter(v=>v[0]>v[1]).length+'/9',C.cyan],
        ['战术星',String(run.stars),C.goldHi],
        ['卡牌',run.build.picks.length+'张',C.green],
      ];
      kpis.forEach(([k,v,col],i)=>{
        const kx=px+i*(kpiW+6);
        this.rect(kx,kpiY,kpiW,kpiH,'rgba(8,17,30,.56)',6,this.alpha(col,.32),.9);
        this.text(v,kx+kpiW/2,kpiY+16,15,col,850,'center',kpiW-8);
        this.text(k,kx+kpiW/2,kpiY+34,10,C.dim,700,'center',kpiW-8);
      });
      if(activeSyn.length){
        let sx=px,sy=kpiY+kpiH+18;
        for(const s0 of activeSyn){
          const lb=s0.short+'·'+s0.count,cw0=this.measure(lb,10.5,700)+28;
          if(sx+cw0>px+pw){sx=px;sy+=24;}
          sx+=this.chip(lb,sx,sy,s0.color,{size:10.5,h:20,icon:s0.icon})+6;
        }
      }else{
        const topSyn=R.synergies?R.synergies(run).filter(s0=>s0.count>0).sort((a1,b1)=>b1.count-a1.count)[0]:null;
        this.text(topSyn?'最高进度 · '+topSyn.name+' '+topSyn.count+'/2':'暂无激活流派共鸣',px,kpiY+kpiH+20,12,C.dim,700,'left',pw);
      }
      const prog=Y.Profile.d.tournament.progress;
      this.text('本级最佳 '+prog.series[run.series].best+'/9  ·  勇者通关 '+prog.series[run.series].braveCrowns+' 次',px,by+bh-18,11.5,C.sub,650,'left',pw);
      const vault=rank===1&&R.hasStarWallet(run)&&!R.gate(run,n)?.open;
      const kitW=vault?Math.floor((left-8)/2):left;
      this.button('cup-kit','回看构筑',x,foot,kitW,41,()=>a.show('cupBuild'),{icon:'cards',size:14});
      if(vault)this.cupVaultPurchase(run,n,x+kitW+8,foot,left-kitW-8);
      const retry=this.cupRetryButton(run,rx,foot,right);
      this.button('cup-new',retry?'下一届':'报名下一届',rx+retry,foot,right-retry,41,()=>a.leaveTournament(),{primary:true,icon:'next',size:15});
      if(this.cupFlyFx&&!this.cupCardFlyFx(this.cupFlyFx))this.cupFlyFx=null;
      return;
    }
    if(s.fork){
      const lane=run.build.lanes[R.laneIndex(run,n)],locked=!!T.tossOf(run,n),g=this.g;
      this.text('抉择路线',px,by+16,15.5,C.text,850);
      this.text(locked?'已锁定':'点选对比后开赛',px+pw,by+16,11,C.dim,650,'right');
      const rh=(bh-34)/2;
      for(const [i,key] of ['club','elite'].entries()){
        const elite=key==='elite',alt=R.stage(run,n,elite),yy=by+29+i*rh,cardH=rh-6,ink=elite?C.orange:C.green,sel=key===lane;
        const cardBg=sel
          ? this.grad(px,yy,px+pw*.75,yy+cardH,[[0,this.alpha(ink,.24)],[.62,'rgba(18,34,50,.88)'],[1,'rgba(9,19,31,.92)']])
          : this.grad(px,yy,px,yy+cardH,[[0,elite?'rgba(38,26,20,.82)':'rgba(14,28,42,.84)'],[1,'rgba(8,17,28,.90)']]);
        this.rect(px,yy,pw,cardH,cardBg,8,sel?ink:this.alpha(ink,elite?.48:.30),sel?1.8:1.05);
        // Subtle venue atmospheric tint strip inside the route card
        g.save();this.YY.rr(g,px+1,yy+1,pw-2,cardH-2,7);g.clip();
        g.globalAlpha=.22;this.venuePreview(alt.venue,px+pw*.42,yy,pw*.58,cardH,0);
        g.globalAlpha=1;
        g.fillStyle=this.grad(px+pw*.42,0,px+pw,0,[[0,'rgba(10,21,34,1)'],[.55,'rgba(10,21,34,.62)'],[1,'rgba(10,21,34,.35)']]);
        g.fillRect(px+pw*.42,yy,pw*.58,cardH);
        if(sel&&!still)this.inkSheen(px,yy,pw,cardH,{radius:8,period:4.2,alpha:.14});
        g.restore();
        this.rect(px+1,yy+6,3.2,cardH-12,ink,1.6);
        if(sel)this.inkTicks(px+4,yy+4,pw-8,cardH-8,this.alpha(ink,.55),5,2);
        this.circle(px+27,yy+cardH*.40,Math.min(18,cardH*.27),this.alpha(ink,sel?.20:.10));
        this.roundPortrait(alt.opponent,px+27,yy+cardH*.40,Math.min(16,cardH*.24),ink,sel?2:1.3);
        this.text(Y.charName(alt.opponent),px+27,yy+cardH-10,9.5,sel?C.goldHi:C.sub,750,'center',44);
        const infoX=px+53,infoW=pw-61;
        const rewardTag=R.evolution.current(run)?(elite?'精英 · 宝室加成':'常规 · 稳步推进'):elite?'珍藏 · 金门+12%':alt.pool?alt.pool+' · 契约':'契约卡';
        const rTagW=this.measure(rewardTag,9.5,800)+12,checkSpace=sel?20:0;
        const titleW=Math.max(54,infoW-rTagW-checkSpace-6);
        this.text((elite?'精英 · ':'常规 · ')+alt.name,infoX,yy+15.5,12,sel?C.goldHi:C.text,850,'left',titleW);
        const rbx=px+pw-checkSpace-rTagW-4;
        this.rect(rbx,yy+7,rTagW,17,this.alpha(elite?C.gold:C.cyan,elite?.22:.16),4.5,this.alpha(elite?C.goldHi:C.cyan,.62),.9);
        this.text(rewardTag,rbx+rTagW/2,yy+15.8,9.5,elite?C.goldHi:C.cyan,800,'center');
        if(sel){
          this.circle(px+pw-13,yy+15.5,7,C.goldHi);
          this.icon('check',px+pw-13,yy+15.8,8.5,'#3a2a10');
        }
        const summary=alt.affix?alt.hall.rule+' '+alt.affix.desc:alt.tip||player.style.scout;
        this.fitWrap(summary,infoX,yy+30,infoW,Math.max(24,cardH-31),C.sub,{size:10.5,min:8.5,weight:600,lead:1.26});
        this.buttons.push({id:'cup-lane-'+key,label:elite?'挑战精英':'常规球场',x:px,y:yy,w:pw,h:cardH,disabled:locked,onClick:()=>{
          if(lane!==key){this.cupPulse={x:px+pw/2,y:yy+cardH/2,r:22,color:ink,at:this.now};this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.5);}
          a.chooseCupLane(run,n,key);
        }});
      }
      if(this.cupPulse&&!this.cupPulseFx(this.cupPulse))this.cupPulse=null;
    }else{
      this.text(s.boss?'馆主情报':'对手情报',px,by+17,15.5,tone,850,'left',pw-74);
      this.button('cup-scout-detail','详细剖析',px+pw-70,by+6,70,23,()=>{this.cupTrialScout=true;this.cupScoutAt=this.now;a.requestDraw();},{size:10.5,radius:5,flat:true,color:tone});
      const tipBoxY=by+33,tipBoxH=Math.max(56,Math.round(bh*.31));
      this.inkInset(px,tipBoxY,pw,tipBoxH,{color:tone,radius:7});
      if(s.mechanic){
        this.icon(s.boss?'trophy':'bolt',px+16,tipBoxY+12,11,tone);
        this.text('机制 · '+s.mechanic,px+26,tipBoxY+12,11,tone,850,'left',pw-34);
      }
      this.fitWrap(s.tip||player.style.scout,px+10,tipBoxY+(s.mechanic?25:11),pw-18,tipBoxH-(s.mechanic?27:12),C.text,{size:11.5,min:9.5,weight:650,lead:1.3});
      const counterY=tipBoxY+tipBoxH+6,counterH=Math.max(36,Math.round(bh*.19));
      this.inkInset(px,counterY,pw,counterH,{color:C.green,radius:7});
      const cTagW=this.measure('应对',10,850)+10;
      this.rect(px+9,counterY+6,cTagW,16,this.alpha(C.green,.18),4,this.alpha(C.green,.48),.85);
      this.text('应对',px+9+cTagW/2,counterY+14.3,10,C.green,850,'center');
      this.fitWrap(s.counter||player.style.scout,px+16+cTagW,counterY+9.5,pw-24-cTagW,counterH-8,'#c8f5dc',{size:11,min:9.5,weight:650,lead:1.25});
      // 对手招式：用实际技能图标徽章呈现，更直观
      const kit=s.kit.filter(Boolean),sy=counterY+counterH+17;
      this.text('招式',px,sy,11,C.dim,750);
      if(!kit.length){
        this.text('基础球路',px+34,sy,11.5,C.cyan,750);
      }else{
        let kx=px+34;
        for(const sid of kit){
          const sk=Y.SKILLS[sid],sn=sk?.short||sk?.name||sid,col=sk?.color||C.cyan;
          const sw0=23+this.measure(sn,10.5,750)+10;
          if(kx+sw0>px+pw+2)break;
          this.rect(kx,sy-11.5,sw0,23,'rgba(8,18,32,.76)',6,this.alpha(col,.48),.95);
          this.skillIconTile(sid,kx+11.5,sy,17);
          this.text(sn,kx+23,sy+.3,10.5,col,750,'left');
          kx+=sw0+6;
        }
      }
      const plan=T.activePlan(run),fY=by+bh-14;
      this.rect(px,fY-14,pw,1,C.line,0);
      this.cupStarIcon(px+8,fY,5.8,true,{glow:.32});
      const buffText=!run.build?.medal?plan.effect:'',buffW=buffText?this.measure(buffText,10,800)+12:0;
      this.text('目标 · '+plan.goal,px+20,fY,11.5,C.goldHi,750,'left',Math.max(80,pw-24-buffW));
      if(buffText){
        const pSt=PLAN[plan.id]||PLAN.attack;
        this.rect(px+pw-buffW,fY-8.5,buffW,17,this.alpha(pSt.color,.18),4.5,this.alpha(pSt.color,.55),.85);
        this.text(buffText,px+pw-buffW/2,fY+.4,10,pSt.hi,800,'center');
      }
    }
    this.button('cup-withdraw','退赛',x,foot,67,41,()=>a.leaveTournament(),{size:13});
    const practiceW=this.cupPracticeButton(run,x+74,foot,left-74);
    this.button('cup-kit',R.evolution.current(run)?'构筑 · '+R.buildOf(run).cards.size+' 张':R.kit.current(run)?'构筑 '+R.kit.status(run).spent+'/10':(practiceW?'构筑 · ':'本届构筑 · ')+run.build.picks.length+' 张',x+74,foot,left-74-practiceW,41,()=>a.show('cupBuild'),{icon:'cards',size:13});
    const ready=R.canPlay(run),toss=T.tossOf(run,n);
    const label=!ready?'先选择路线':!toss?'投币开赛':run.retryRound===n+1?'开始重试':'开始本关';
    this.cupPlayButtons(run,label,rx,foot,right,ready);
    if(this.cupTrialScout)this.drawTrialScout(run,s,player);
    if(this.cupInfo==='plan')this.drawCupInfo(run,view.current,view.current.mine,s.opponent,player);
    else this.cupInfoShown=null;
    if(this.cupToss)this.drawCupToss();
    if(this.cupFlyFx&&!this.cupCardFlyFx(this.cupFlyFx))this.cupFlyFx=null;
  };
  P.cupBuild=function(){
    const a=this.app,Y=this.YY,R=Y.CupTrial,run=Y.Profile.d.tournament.run;
    if(R.kit.current(run))return this.cupLoadout(run);
    this.header('本届构筑','',()=>a.back('tournament'));if(!run?.build)return;
    const {x,y,left,rx,right,h}=layout(this,PAD),{skills}=R.buildOf(run),picks=run.build.picks;
    this.cupStadium('arena',x,y,left,h,C.cyan,{left:.54});
    this.homeFigure(run.hero,x+left*.48,y+4,left*.50,h*.74);
    const tx=x+15,tw=left*.54;
    this.text(Y.charName(run.hero),tx,y+22,21,C.text,900,'left',tw);
    this.text(run.build.medal?'勇者勋章 · 纯净挑战':'常规构筑',tx,y+43,11.5,C.gold,750,'left',tw);
    // 主动技能实体槽位（2 格）
    const slotW=(tw-6)/2,slotH=28,slotY=y+54;
    for(let i=0;i<2;i++){
      const sid=skills[i],sx=tx+i*(slotW+6),sk=sid?Y.SKILLS[sid]:null,col=sk?.color||C.dim;
      this.rect(sx,slotY,slotW,slotH,sid?'rgba(8,20,34,.74)':'rgba(8,17,30,.42)',5,this.alpha(col,sid?.52:.22),sid?1.1:.9);
      if(sid){
        this.skillIconTile(sid,sx+14,slotY+slotH/2,18);
        this.text(sk.short||sk.name,sx+27,slotY+slotH/2+.3,11,col,800,'left',slotW-31);
      }else{
        this.text('空技槽',sx+slotW/2,slotY+slotH/2+.3,10,C.dim,650,'center',slotW-8);
      }
    }
    const curStats=R.loadout(run,{}).stats,baseStats=Y.buildStats(run.build.medal?{}:{char:run.hero,...run.build.gear});
    const statY=slotY+slotH+9,colW=(tw-6)/2,rowH=24;
    STAT_ROWS.forEach(([label,key,inv],i)=>{
      const bx=tx+(i%2)*(colW+6),by=statY+Math.floor(i/2)*(rowH+4);
      const delta=Math.round(((curStats[key]||1)/(baseStats[key]||1)-1)*100),good=inv?delta<0:delta>0;
      const valCol=delta===0?C.sub:good?C.green:C.red;
      this.rect(bx,by,colW,rowH,'rgba(8,17,30,.66)',5,this.alpha(valCol,delta?.48:.18),.9);
      this.text(label,bx+7,by+rowH/2,10.5,C.dim,700,'left');
      this.text(delta===0?'基准':(delta>0?'+':'')+delta+'%',bx+colW-7,by+rowH/2,11,valCol,850,'right');
    });
    const gear=run.build.gear;
    this.text(gear?Y.gear(gear.racket).name+' · '+Y.gear(gear.shoe).name:'装备与试炼天赋封存',tx,y+h-16,11,C.sub,650,'left',left-30);
    const canSwitch=R.canSetIntent(run);
    if(run.format==='trial'&&run.build.version===2){
      const intent=R.intentOf(run),swY=statY+3*(rowH+4)+7,switchW=108;
      const labelW=left-30-(canSwitch?switchW+8:0);
      this.text(intent?'流派偏好 · '+R.archetypes[intent].name:'流派偏好 · 自由构筑',tx,swY+2,12,intent?R.archetypes[intent].color:C.cyan,800,'left',labelW);
      this.text(intent?'优先出现同流派卡牌':'按场馆与持牌发牌',tx,swY+17,10,C.dim,650,'left',labelW);
      if(canSwitch)this.button('cup-intent-switch','切换偏好',x+left-15-switchW,swY-3,switchW,28,()=>{this.cupIntentOpen=run;this.cupIntentAt=this.now;a.requestDraw();},{icon:'retry',size:11,radius:5});
    }
    const syns=R.synergies?R.synergies(run):[],active=syns.filter(s=>s.level>0);
    this.text(syns.length?'流派共鸣':'本届卡牌',rx+2,y+11,14.5,C.goldHi,850);
    this.text('已收 '+picks.length+' 张',rx+right-2,y+11,12,C.sub,700,'right');
    const sw=(right-16)/5,syY=y+25,syH=36;
    const curIntent=R.intentOf(run);
    const focusSyn=syns.find(s=>s.id===this.cupBuildSyn)
      ||[...active].sort((a1,b1)=>b1.level-a1.level||b1.count-a1.count)[0]
      ||syns.find(s=>s.count>0)
      ||syns.find(s=>s.id===curIntent)
      ||syns[0]||null;
    syns.forEach((s,i)=>{
      const bx=rx+i*(sw+4),lit=s.level>0,sel=focusSyn?.id===s.id;
      this.rect(bx,syY,sw,syH,sel?this.alpha(s.color,.26):lit?this.alpha(s.color,.15):'rgba(12,24,36,.74)',5,sel?C.goldHi:lit?s.color:'rgba(154,205,240,.16)',sel?1.6:lit?1.3:.9);
      this.text(s.short,bx+sw/2,syY+11,11,sel||lit?s.color:C.dim,800,'center');
      const ratio=Math.min(1,s.count/4),bw0=sw-14;
      this.rect(bx+7,syY+22,bw0,3,'rgba(154,205,240,.16)',1.5);
      if(ratio>0)this.rect(bx+7,syY+22,Math.max(4,bw0*ratio),3,s.color,1.5);
      this.text(s.level===2?'满阶 · '+s.count:s.count+'/'+s.nextNeed,bx+sw/2,syY+31,9.5,lit?C.goldHi:C.dim,750,'center');
      this.buttons.push({id:'cup-syn-'+s.id,label:s.name,x:bx,y:syY,w:sw,h:syH,onClick:()=>{this.cupBuildSyn=s.id;a.requestDraw();}});
    });
    const descY=syY+syH+6,descH=focusSyn?108:0;
    if(focusSyn){
      focusSyn.tiers.forEach((tier,i)=>{
        const top=descY+i*56,lit=focusSyn.count>=tier.need;
        this.inkInset(rx,top,right,52,{color:lit?focusSyn.color:C.dim,radius:6});
        this.text('集齐 '+tier.need+' 张 · '+tier.name,rx+10,top+11,11,focusSyn.color,850,'left',right-75);
        this.text(lit?'已激活':'差 '+(tier.need-focusSyn.count)+' 张',rx+right-10,top+11,10,lit?C.goldHi:C.dim,750,'right',58);
        this.fitWrap(tier.desc,rx+10,top+24,right-20,30,lit?C.text:C.sub,{size:10.5,min:9,weight:600,lead:1.24});
      });
    }
    const listY=descY+descH+6,listH=y+h-listY;
    if(!picks.length){this.wrap('赢得对局后，在三选一中选择强化卡牌加入构筑。',rx+3,listY+24,right-15,13.5,C.sub,20);return;}
    const rows=picks.map(p=>{const c=R.describe(p.id,run),lines=this.lines(c.desc,right-58,11,600);return {p,c,lines,height:Math.max(48,28+lines.length*14.5)};});
    this.scrollArea('cup-build-list',rx,listY,right,listH,rows.reduce((s,v)=>s+v.height+5,0),yy=>{
      for(const {p,c,lines,height} of rows){
        const st=TRIAL_STYLE[c.kind]||TRIAL_STYLE['球路'],ink=st.ink;
        this.rect(rx,yy,right,height,c.kind==='金色'?'#2c2416':'#132637',6,this.alpha(ink,.46),1);
        this.rect(rx+1,yy+5,2.8,height-10,ink,1.4);
        this.circle(rx+22,yy+height/2,13,this.alpha(ink,.16),this.alpha(ink,.5),1);
        require('./cup-illustrations').draw(this,c,rx+22,yy+height/2,25);
        const source=p.round===9?'冠军金卡':'第'+p.round+(run.format==='trial'?'关':'轮')+' · '+c.kind;
        const labelWidth=this.measure(source,10,750)+3;
        this.text(c.name,rx+42,yy+13,13,ink,850,'left',right-labelWidth-58);
        this.text(source,rx+right-10,yy+13,10,this.alpha(ink,.85),750,'right',labelWidth);
        lines.forEach((line,i)=>this.text(line,rx+42,yy+30+i*14.5,11,C.sub,600,'left',right-52));
        yy+=height+5;
      }
    });
    if(canSwitch&&this.cupIntentOpen===run)this.drawCupIntentSwitch(run);
  };
  /** 幕间切换流派偏好：影响后续发牌方向，已获得卡牌全部保留 */
  P.drawCupIntentSwitch=function(run){
    const a=this.app,Y=this.YY,R=Y.CupTrial;
    const box=this.cupModal(540,296,{at:this.cupIntentAt??(this.cupIntentAt=this.now),accent:C.gold,onScrim:()=>{this.cupIntentOpen=false;a.requestDraw();}});
    const {x,y,w}=box,tx=x+20,tw=w-40,gap=8,cw2=(tw-gap*2)/3,ch2=64;
    this.text('切换流派偏好',tx,y+26,19.5,C.goldHi,850,'left',tw);
    this.text('之后抽牌时，新流派的牌更容易出现。',tx,y+45,11.5,C.sub,650,'left',tw);
    const opts=R.intents.concat(['free']),cur=R.intentOf(run)||'free';
    opts.forEach((id,i)=>{
      const free=id==='free',ar=free?null:R.archetypes[id],col=free?C.cyan:ar.color,sel=cur===id;
      const bx=tx+(i%3)*(cw2+gap),by=y+60+Math.floor(i/3)*(ch2+8);
      this.rect(bx,by,cw2,ch2,sel?this.alpha(col,.22):'rgba(10,22,34,.74)',6,sel?C.goldHi:this.alpha(col,.42),sel?1.6:1);
      if(ar)require('./cup-illustrations').draw(this,{group:'school',id},bx+cw2/2-32,by+16,22);
      this.text(free?'自由构筑':ar.name,bx+cw2/2+(ar?9:0),by+17,12.5,sel?C.goldHi:col,850,'center',cw2-8);
      this.fitWrap(free?'不优先抽取特定流派。':R.intentNotes[id],bx+8,by+24,cw2-16,ch2-28,sel?C.text:C.sub,{size:9.5,min:8.5,weight:600,lead:1.2});
      this.buttons.push({id:'cup-intent-pick-'+id,label:free?'自由构筑':ar.name,x:bx,y:by,w:cw2,h:ch2,disabled:sel,onClick:()=>{
        if(!R.setIntent(run,id))return;
        Y.Profile.save();this.cupIntentOpen=false;
        if(a.settings.sound!==false)Y.Audio.menu('confirm');
        a.requestDraw();
      }});
    });
    const by2=y+60+2*(ch2+8);
    this.text('本届仅有一次切换机会',tx,by2+16,11,C.dim,650,'left',tw-116);
    this.button('cup-intent-cancel','保持现状',tx+tw-104,by2+2,104,30,()=>{this.cupIntentOpen=false;a.requestDraw();},{radius:5,size:12.5});
  };
  /** 试炼路线：三幕山径 + 右侧情报台 */
  P.cupTrialMap=function(run){
    const a=this.app,Y=this.YY,R=Y.CupTrial,n=run.results.length,rank=Y.Tournament.view(run).rank;
    const top=Math.max(55,this.capB+5),foot=this.H-53,w=Math.min(1060,this.W-2*PAD),x=(this.W-w)/2,y=top,h=Math.min(400,foot-top-4);
    const g=this.g,still=!!this.P.web?.reducedMotion?.();
    if(still)this.cupMapAt=this.now-9;
    else if(!(this.now-(this.cupMapSeen??-9)<.25))this.cupMapAt=this.now;
    this.cupMapSeen=this.now;
    const age=this.now-this.cupMapAt,inspectIdx=this.cupMapInspect!=null?this.cupMapInspect:Math.min(8,n);
    this.header('试炼路线',Y.charName(run.hero)+(run.build.medal?' · 勇者勋章':''),()=>a.back('tournament'));
    const wins=run.results.filter(v=>v[0]>v[1]).length;
    this.text('胜场 '+wins+' / 9'+(run.stars?'　战术星 '+run.stars:''),Math.min(this.capL,x+w)-2,28,12,C.goldHi,750,'right');

    const gap=12,leftW=Math.round((w-gap)*.635),rightW=w-leftW-gap,rx=x+leftW+gap;
    const rowGap=9,rowH=(h-rowGap*2)/3;
    const gateW=Math.max(56,Math.min(62,Math.round(leftW*.13)));
    const lead=Math.max(6,Math.min(9,Math.round(leftW*.02))),conn=Math.max(8,Math.min(13,Math.round(leftW*.022)));
    const nodeW=(leftW-gateW-lead-conn*2)/3;
    const pr=Math.min(13,rowH*.16),txOff=8+pr*2+5,tw=nodeW-txOff-6;
    const nameSize=Math.min(12.5,Math.floor(tw/6*2)/2),subSize=Math.min(10,Math.floor(tw/5.8*2)/2);
    const gateLabel=Math.min(10.5,(gateW-10)/3.2),gateChapter=Math.min(10,(gateW-10)/4.5);
    const nodeX=j=>x+gateW+lead+j*(nodeW+conn);

    for(let k=0;k<3;k++){
      const col=ACT_TONE[k],gy=y+k*(rowH+rowGap),cy=gy+rowH/2;
      const rowAge=age-k*.07,re=still?1:this.easeOut(Math.max(0,rowAge)/.34);
      const actDone=n>=(k+1)*3,actLive=!rank&&n>=k*3&&n<(k+1)*3;
      g.save();g.globalAlpha*=.18+re*.82;g.translate(0,(1-re)*10);
      this.rect(x-5,gy-4,leftW+10,rowH+8,'rgba(7,16,27,.30)',10,'rgba(154,205,240,.07)',1);
      if(k){const py0=gy-rowGap;g.strokeStyle=this.alpha(ACT_TONE[k-1],n>=k*3?.85:.32);g.lineWidth=1.6;g.beginPath();g.moveTo(x+gateW/2+2,py0+1);g.lineTo(x+gateW/2+2,gy-1);g.stroke();this.circle(x+gateW/2+2,gy-rowGap/2,2.2,this.alpha(ACT_TONE[k-1],n>=k*3?.95:.5));}
      // 幕门
      this.rect(x+1,gy+4,gateW,rowH,'rgba(2,6,14,.38)',6);
      this.rect(x,gy,gateW,rowH,this.grad(x,gy,x+gateW*.7,gy+rowH,[[0,actLive?this.mixHex('#22384c',col,.20):'#1a2c3f'],[1,'#0c1928']]),6,this.alpha(col,actLive?.9:actDone?.55:.26),actLive?1.5:1);
      this.rect(x+1,gy+7,2.6,rowH-14,col,1.3);
      const gcx=x+gateW/2+2;
      this.text('第 '+(k+1)+' 幕',gcx,gy+14,gateLabel,col,800,'center',gateW-10);
      if(actDone){const sy=gy+rowH*.52,sr=Math.min(13,rowH*.17);this.circle(gcx,sy,sr,this.grad(gcx-sr,sy-sr,gcx+sr,sy+sr,[[0,C.goldHi],[1,C.goldLo]]),'rgba(58,42,16,.55)',1);this.icon('check',gcx,sy+.5,sr*1.25,'#3a2a10');}
      else this.text(String(k+1),gcx,gy+rowH*.52,Math.min(30,rowH*.36),this.alpha(col,actLive?.96:.42),900,'center');
      this.text(R.stage(run,k*3).chapter||R.acts[k],gcx,gy+rowH-15,gateChapter,actLive?C.text:C.sub,700,'center',gateW-10);
      // 轨道（修复：使用全局关次 i 而非幕内索引 j）
      for(let j=0;j<3;j++){
        const i=k*3+j,x0=j?nodeX(j-1)+nodeW:x+gateW,x1=nodeX(j),lit=i<=n,flow=!still&&i===n&&!rank;
        const forked=!lit&&R.stage(run,i).fork&&!run.build.lanes[R.laneIndex(run,i)];
        this.rect(x0,cy-1,Math.max(1,x1-x0),2,'rgba(154,205,240,.16)',1);
        if(lit)this.rect(x0,cy-1,Math.max(1,x1-x0),2,this.grad(x0,0,x1,0,[[0,this.alpha(C.gold,.35)],[1,flow?col:C.gold]]),1);
        if(flow||forked){g.save();g.strokeStyle=flow?this.alpha(C.goldHi,.95):this.alpha(col,.6);g.lineWidth=2;g.setLineDash([4,4]);if(flow)g.lineDashOffset=-this.now*22;g.beginPath();g.moveTo(x0,cy);g.lineTo(x1,cy);g.stroke();g.restore();}
        if(forked){g.save();g.translate(x1,cy);g.rotate(Math.PI/4);this.rect(-3,-3,6,6,'#0d1a29',1,col,1.2);g.restore();}
        else this.circle(x1,cy,lit?2.6:2,lit?C.goldHi:'rgba(154,205,240,.3)',null);
      }
      for(let j=0;j<3;j++){
        const i=k*3+j,s=R.stage(run,i),score=run.results[i],xx=nodeX(j),yy=gy;
        const done=!!score,won=done&&score[0]>score[1],cur=i===n&&!rank,chosen=inspectIdx===i,reached=done||cur||rank===1;
        const tone=s.boss?C.gold:s.elite?C.orange:col;
        const ne=still?1:this.easeOut(Math.max(0,rowAge-j*.05)/.34);
        g.save();g.globalAlpha*=(.2+ne*.8)*(reached?1:.62);g.translate(0,(1-ne)*12);
        this.rect(xx+1,yy+4,nodeW,rowH,'rgba(2,6,14,.44)',7);
        g.save();this.YY.rr(g,xx,yy,nodeW,rowH,7);g.clip();
        this.venuePreview(s.venue,xx,yy,nodeW,rowH,0);
        g.fillStyle=this.grad(xx,0,xx+nodeW,0,[[0,'rgba(7,16,27,.94)'],[.42,'rgba(8,18,30,.70)'],[1,'rgba(9,20,33,.22)']]);g.fillRect(xx,yy,nodeW,rowH);
        g.fillStyle=this.grad(0,yy,0,yy+rowH,[[0,'rgba(6,14,24,.16)'],[.5,'rgba(6,14,24,0)'],[1,'rgba(5,12,21,.76)']]);g.fillRect(xx,yy,nodeW,rowH);
        if(cur){const p=.5+.5*Math.sin(this.now*3.2);g.fillStyle=this.alpha(tone,.06+p*.05);g.fillRect(xx,yy,nodeW,rowH);}
        g.restore();
        this.rect(xx+7,yy+1,nodeW-14,s.boss?2.4:1.6,this.grad(xx+7,0,xx+nodeW-7,0,[[0,tone],[1,this.alpha(tone,0)]]),0);
        if(cur){const p=.5+.5*Math.sin(this.now*3.2);this.rect(xx-2-p*1.4,yy-2-p*1.4,nodeW+4+p*2.8,rowH+4+p*2.8,null,9,this.alpha(tone,.22+p*.24),1.5);}
        this.rect(xx,yy,nodeW,rowH,null,7,chosen?C.goldHi:cur?tone:done?this.alpha(won?C.gold:C.red,.78):this.alpha(tone,s.boss?.54:.32),chosen?2:cur?1.65:1);
        if(s.boss&&!chosen)this.inkTicks(xx+4,yy+4,nodeW-8,rowH-8,this.alpha(C.gold,.34),5,2);
        if(chosen){this.inkTicks(xx+4,yy+4,nodeW-8,rowH-8,this.alpha(C.goldHi,.62),6,3);if(!still)this.inkSheen(xx,yy,nodeW,rowH,{radius:7,period:3.4,alpha:.22,width:Math.min(70,nodeW*.5)});}
        this.rect(xx+7,yy+7,21,15,'rgba(6,13,23,.74)',4,this.alpha(tone,.52),.9);
        this.text(String(i+1).padStart(2,'0'),xx+17.5,yy+14.8,9.5,tone,850,'center');
        this.icon(s.boss?'trophy':s.fork?'map':'racket',xx+36,yy+14.5,12,this.alpha(tone,.92));
        const tag=score?score.join(':'):cur?'当前关':s.target+' 分';
        const tagCol=score?(won?C.goldHi:'#ffc0b6'):cur?C.goldHi:C.sub,tagW=this.measure(tag,10,800)+12;
        this.rect(xx+nodeW-tagW-7,yy+7,tagW,16,score?(won?'rgba(255,207,118,.20)':'rgba(255,150,139,.18)'):cur?this.alpha(C.gold,.22):'rgba(6,13,23,.66)',4,this.alpha(score?(won?C.gold:C.red):cur?C.goldHi:'rgba(154,205,240,.24)',.85),.9);
        this.text(tag,xx+nodeW-tagW/2-7,yy+15.3,10,tagCol,800,'center');
        const px=xx+8+pr,py=yy+rowH-8-pr,tx=xx+txOff;
        this.roundPortrait(s.opponent,px,py,pr,cur||chosen?tone:this.alpha(tone,.55),cur||chosen?1.8:1.1);
        if(!reached){const lx=px+pr-2,ly=py+pr-2;this.circle(lx,ly,5.6,'#0d1a29','rgba(161,186,208,.55)',1);this.icon('lock',lx,ly,7.5,'rgba(161,186,208,.8)');}
        this.text(s.name,tx,py-7,nameSize,cur||chosen?C.goldHi:C.text,850,'left',tw);
        this.text(done?Y.charName(s.opponent):(s.mechanic||''),tx,py+8,subSize,done?(won?C.gold:C.red):C.sub,700,'left',tw);
        g.restore();
        this.buttons.push({id:'cup-map-node-'+i,label:s.name,x:xx,y:yy,w:nodeW,h:rowH,onClick:()=>{if(this.cupMapInspect!==i){this.cupMapInspect=i;this.cupMapPickAt=this.now;}a.requestDraw();}});
      }
      g.restore();
    }

    // 右侧情报台
    const sel=R.stage(run,inspectIdx),selTone=sel.boss?C.gold:sel.elite?C.orange:C.cyan;
    const ie=still?1:this.easeOut(Math.max(0,age-.14)/.36),pickAge=this.cupMapPickAt!=null&&!still?this.now-this.cupMapPickAt:9;
    const pe=still?1:this.easeOut(Math.min(1,Math.max(0,pickAge)/.24));
    g.save();g.globalAlpha*=(.18+ie*.82)*(.35+pe*.65);g.translate((1-ie)*16,0);
    this.kineticBlade(rx,y,rightW,h,{slantL:5,accent:selTone,accentWidth:2.6,top:'#25405a',bot:'#0e1d2e'});
    const px=rx+13,pw=rightW-26,lhOf=s=>Math.round(s*1.32*10)/10;
    const tip=sel.tip||'常规对局，无额外场地机制。',counter=sel.counter||'—';
    const oppH=Math.min(36,Math.round(h*.13)),footH=26,gapY=6;
    let bannerH=Math.round(h*.22),ts=11.5,cs=11,tLines=[],cLines=[];
    for(let guard=0;guard<12;guard++){
      tLines=this.lines(tip,pw-22,ts,650);cLines=this.lines(counter,pw-50,cs,650);
      const need=26+tLines.length*lhOf(ts)+22+cLines.length*lhOf(cs),room=h-11-bannerH-oppH-footH-gapY*4;
      if(need<=room||(ts<=9.5&&cs<=9.5))break;
      if(ts>9.5)ts=Math.max(9.5,ts-.5);
      if(cs>9.5)cs=Math.max(9.5,cs-.5);
    }
    const over=26+tLines.length*lhOf(ts)+22+cLines.length*lhOf(cs)-(h-11-bannerH-oppH-footH-gapY*4);
    if(over>0)bannerH=Math.max(40,bannerH-over);
    const by=y+11+bannerH;
    g.save();this.YY.rr(g,px,y+11,pw,bannerH,6);g.clip();
    this.venuePreview(sel.venue,px,y+11,pw,bannerH,0);
    g.fillStyle=this.grad(0,y+11,0,by,[[0,'rgba(6,14,24,.26)'],[.42,'rgba(6,14,24,.56)'],[1,'rgba(6,14,24,.95)']]);g.fillRect(px,y+11,pw,bannerH);
    g.restore();
    this.rect(px,y+11,pw,bannerH,null,6,this.alpha(selTone,.5),1);
    this.rect(px+6,y+11,Math.min(70,pw*.3),1.6,selTone,0);
    const points=sel.target+' 分',pointsW=this.measure(points,10,750)+14;
    this.rect(px+pw-pointsW-8,y+18,pointsW,17,'rgba(6,13,23,.74)',4,this.alpha(selTone,.55),.9);
    this.text(points,px+pw-pointsW/2-8,y+26.8,10,selTone,750,'center');
    const roundLabel='第 '+(inspectIdx+1)+' 关',chapterLabel=roundLabel+' · '+(sel.chapter||R.acts[sel.act]);
    const titleW=pw-pointsW-28;
    this.text(this.measure(chapterLabel,10.5,800)<=titleW?chapterLabel:roundLabel,px+10,y+26,10.5,selTone,800,'left',titleW);
    const forkOpen=sel.fork&&!run.build.lanes[R.laneIndex(run,inspectIdx)];
    this.text(forkOpen?sel.name+' · 岔路':sel.name,px+10,by-17,Math.min(19,pw/9.5),C.text,900,'left',pw-20);
    const oy=by+gapY;
    this.roundPortrait(sel.opponent,px+15,oy+oppH/2,Math.min(14,oppH*.42),selTone,1.6);
    const pills=pw>=236?rivalPills(sel.stats).slice(0,pw>=300?2:1):[];let sx=px+pw;
    for(const t of pills.slice().reverse()){const w0=this.measure(t,9.5,800)+10;sx-=w0;this.rect(sx,oy+oppH/2-8,w0,16,this.alpha(selTone,.14),4,this.alpha(selTone,.5),.85);this.text(t,sx+w0/2,oy+oppH/2+.4,9.5,this.alpha(selTone,.95),800,'center');sx-=5;}
    const nameW=Math.max(40,sx-px-36-6),kit=sel.kit.filter(Boolean);
    this.text(Y.charName(sel.opponent),px+36,oy+oppH/2-8,13,C.text,850,'left',nameW);
    this.text(kit.length?Y.kitNames(kit,true):'基础球路',px+36,oy+oppH/2+8,10.5,C.cyan,700,'left',nameW);
    const my=oy+oppH+gapY,mh=26+tLines.length*lhOf(ts);
    this.inkInset(px,my,pw,mh,{color:selTone,radius:6});
    this.text(sel.mechanic?'机制 · '+sel.mechanic:'场地规则',px+11,my+12,11,selTone,800,'left',pw-22);
    if(sel.footwork)this.text(footworkText(sel),px+pw-11,my+12,10,C.goldHi,750,'right',pw-114);
    tLines.forEach((l,i)=>this.text(l,px+11,my+26+i*lhOf(ts),ts,C.text,650));
    const ky=my+mh+gapY,kh=22+cLines.length*lhOf(cs);
    this.inkInset(px,ky,pw,kh,{color:C.green,radius:6});
    this.text('应对',px+11,ky+11,10.5,C.green,800);
    cLines.forEach((l,i)=>this.text(l,px+40,ky+11+i*lhOf(cs),cs,'#c8f5dc',650));
    const fy=y+h-15;
    this.rect(px,fy-12,pw,1,C.line,0);
    this.icon('star',px+8,fy+2,12,C.gold);
    this.text('掉落 · '+(sel.pool||'常规'),px+20,fy+2,11,C.goldHi,750,'left',pw-20-62);
    const sc=run.results[inspectIdx];
    const status=sc?(sc[0]>sc[1]?(rank===1&&inspectIdx===8?'夺冠 '+sc.join(':'):'已过 '+sc.join(':')):'止步 '+sc.join(':')):inspectIdx===n&&!rank?'本关待战':rank?'未抵达':'未解锁';
    this.text(status,px+pw,fy+2,11,sc?(sc[0]>sc[1]?C.gold:C.red):inspectIdx===n&&!rank?selTone:C.dim,800,'right',60);
    g.restore();
  };
  /** 羽冠秘典：2×3 试炼天赋成长台 / 卡牌图鉴陈列架与鉴赏台 */
  P.cupCodex=function(){
    const a=this.app,Y=this.YY,R=Y.CupTrial,meta=Y.Profile.d.tournament.progress,{x,y,w,h,foot}=layout(this,PAD),tab=this.cupCodexTab||'talents',g=this.g;
    this.header('羽冠秘典','',()=>a.back('tournament'));
    this.seg('codex-tab',this.capL-258,10,252,34,[['talents','试炼天赋'],['forms','流派修习'],['cards','卡牌图鉴']],tab,v=>{this.cupCodexTab=v;a.requestDraw();},{size:12});
    const collection=Object.keys(R.cards).concat(Object.keys(R.evolution.cards).filter(id=>!id.includes(':')||Y.skillOwner(id.split(':')[1])));
    const totalCards=collection.length,discovered=new Set([...(meta.discovered||[]),...(meta.found||[])]),found=discovered.size;
    const fullH=foot+34-y;
    if(tab==='forms'){
      this.cupCodexForm||={id:'power'};
      this.text('流派修习',x,y+13,17,C.goldHi,900);
      this.text('赛前选一个目标，每分最多触发一次加成',x+w,y+13,11.5,C.sub,700,'right',w-106);
      this.cupPracticePanel(x,y+34,w,fullH-35,this.cupCodexForm,null);
      return;
    }
    if(tab==='talents'){
      const still=!!this.P.web?.reducedMotion?.();
      this.marksPill(x,y,{h:26,size:12.5,marks:meta.marks||0,showLabel:true});
      this.text('最佳 '+meta.best+'/9  ·  已击败馆主 '+(meta.distinctBoss||0)+'/'+R.guardians.length,x+w,y+13,11.5,C.sub,650,'right',w-145);
      const bodyY=y+34,bodyH=fullH-40,cols=3,gap=10,cw=(w-gap*(cols-1))/cols;
      const run=Y.Profile.d.tournament.run;
      const describe=(def,lv)=>{
        if(def.id!=='amulet'||(run&&!R.kit.current(run)))return def.desc(lv);
        const gain=amuletBonus(lv,run?.series||a.cupSeries);
        return `体力<30 回${gain.stamina}体 · 最多+${gain.energy}能`+(lv>=3?' · 体耗-4%':'');
      };
      const cards=R.talentDefs.map(def=>{
        const lv=meta.talents?.[def.id]||0,maxed=lv>=def.max;
        const lines=[];
        const add=(label,level)=>{
          const parts=describe(def,level).split(' · ');
          let text=parts.shift();
          for(const part of parts){
            const next=text+' · '+part;
            if(this.measure(next,11.5,650)>cw-57){
              lines.push({label,text});label='';text=part;
            }else text=next;
          }
          lines.push({label,text});
        };
        if(lv)add('当前',lv);
        if(!maxed)add('下级',lv+1);
        return {def,lv,maxed,lines};
      });
      const rows=Math.ceil(cards.length/cols);
      const ch=Math.max((bodyH-(rows-1)*gap)/rows,90+15*Math.max(...cards.map(c=>c.lines.length)));
      this.scrollArea('cup-talents',x,bodyY,w,bodyH,rows*(ch+gap)-gap,top=>{
        cards.forEach(({def,lv,maxed,lines},i)=>{
          const bx=x+(i%cols)*(cw+gap),by=top+Math.floor(i/cols)*(ch+gap);
          const cost=maxed?0:def.costs[lv],canBuy=!maxed&&(meta.marks||0)>=cost,pressed=this.isPressed('cup-talent-'+def.id);
          this.kineticBlade(bx,by,cw,ch,{slantL:3,accent:maxed?C.goldHi:def.color,accentWidth:2.4,top:maxed?'#3a3220':lv?'#254256':'#1a3042',bot:'#0d1c2c'});
          if(maxed)this.inkTicks(bx+4,by+4,cw-8,ch-8,this.alpha(C.goldHi,.42),5,2);
          // Sculpted icon medallion with halo
          const ix0=bx+26,iy0=by+26;
          const mg=g.createRadialGradient(ix0,iy0,2,ix0,iy0,22);
          mg.addColorStop(0,this.alpha(def.color,lv?.28:.14));mg.addColorStop(1,'rgba(0,0,0,0)');
          g.fillStyle=mg;g.fillRect(ix0-22,iy0-22,44,44);
          this.circle(ix0,iy0,15.5,this.grad(ix0-14,iy0-14,ix0+14,iy0+14,[[0,this.alpha(def.color,lv?.32:.16)],[1,'rgba(8,17,29,.84)']]),this.alpha(def.color,lv?.82:.48),1.2);
          this.icon(def.icon,ix0,iy0,16,maxed?C.goldHi:def.color);
          this.text(def.name,bx+48,by+18,15,lv?C.text:C.sub,850,'left',cw-58);
          // Beveled level crystals (scales cleanly for 6 levels)
          const segGap=3,segW=Math.max(8,Math.min(18,Math.floor((cw-96)/def.max)-segGap));
          for(let k=0;k<def.max;k++){
            const sx0=bx+48+k*(segW+segGap),lit=k<lv;
            this.rect(sx0,by+32.5,segW,5,lit?this.grad(sx0,by+32,sx0,by+38,[[0,'#fff8e6'],[.4,def.color],[1,this.alpha(def.color,.7)]]):'rgba(8,17,28,.75)',2.5,lit?this.alpha(def.color,.85):'rgba(154,205,240,.20)',.7);
          }
          this.text(maxed?'MAX':lv+'/'+def.max,bx+48+def.max*(segW+segGap)+4,by+35.5,10,maxed?C.goldHi:lv?def.color:C.dim,850);
          lines.forEach(({label,text},k)=>{
            const ty=by+53+k*15;
            if(label)this.text(label,bx+13,ty,10.5,label==='下级'?C.goldHi:C.sub,750);
            this.text(text,bx+43,ty,11.5,lv?C.text:C.sub,650,'left',cw-57);
          });
          // Refined tactile upgrade bar (balanced visual weight, embedded marks emblem)
          const ubX=bx+12,ubY=by+ch-35,ubW=cw-24,ubH=27;
          const uBg=maxed
            ? this.grad(ubX,ubY,ubX+ubW,ubY+ubH,[[0,'rgba(72,56,22,.52)'],[1,'rgba(30,26,18,.58)']])
            : canBuy
              ? this.grad(ubX,ubY,ubX+ubW,ubY+ubH,pressed?[[0,this.alpha(def.color,.45)],[1,'rgba(18,34,52,.92)']]:[[0,this.alpha(def.color,.30)],[.6,'rgba(26,46,66,.92)'],[1,'rgba(14,28,44,.94)']])
              : 'rgba(8,17,29,.62)';
          this.rect(ubX,ubY,ubW,ubH,uBg,6.5,maxed?this.alpha(C.goldHi,.55):canBuy?this.alpha(def.color,.82):'rgba(154,205,240,.14)',canBuy?1.35:1);
          if(canBuy&&!still)this.inkSheen(ubX,ubY,ubW,ubH,{radius:6.5,period:4.8,offset:i*.15,alpha:.14});
          if(maxed){
            this.icon('check',ubX+ubW/2-24,ubY+ubH/2,11,C.goldHi);
            this.text('已满级',ubX+ubW/2+6,ubY+ubH/2+.4,11.5,C.goldHi,850,'center');
          }else{
            const lbl='升级 · '+cost+' 羽印',lw0=this.measure(lbl,11.5,850);
            this.marksEmblem(ubX+ubW/2-lw0/2-8,ubY+ubH/2,14);
            this.text(lbl,ubX+ubW/2+7,ubY+ubH/2+.4,11.5,canBuy?C.goldHi:C.dim,850,'center',ubW-28);
          }
          this.buttons.push({id:'cup-talent-'+def.id,label:maxed?'已满级':'升级 · '+cost+' 羽印',x:ubX,y:ubY,w:ubW,h:ubH,disabled:!canBuy,onClick:()=>{
            if(a.buyCupTalent(def.id)){
              this.cupPulse={x:bx+cw/2,y:by+ch/2,r:24,color:def.color,at:this.now};
              this.cupShowUntil=Math.max(this.cupShowUntil||0,this.now+.55);
            }
          }});
        });
      });
      if(this.cupPulse&&!this.cupPulseFx(this.cupPulse))this.cupPulse=null;
      return;
    }
    const filter=this.cupCodexFilter||'all';
    const filters=[['all','全部',C.cyan],['属性','属性',C.green],['被动','被动',C.cyan],['主动','主动',C.goldHi],['拓展','拓展',C.purple]];
    let fx=x;
    for(const [k,label,col] of filters){
      const fw=Math.ceil(this.measure(label,11.5,750))+26,on=filter===k;
      this.button('codex-f-'+k,label,fx,y,fw,26,()=>{this.cupCodexFilter=k;this.cupCodexPick=null;a.requestDraw();},{size:11.5,weight:750,radius:5,selected:on,color:on?col:C.sub});
      fx+=fw+5;
    }
    const ms=R.nextMilestone(meta),rightBarW=x+w-fx-8;
    if(ms?.ready){
      const bw=Math.min(176,rightBarW);
      this.button('codex-milestone','领「'+ms.name+'」+'+ms.reward+' 羽印',x+w-bw,y,bw,26,()=>a.claimCupMilestone(),{primary:true,icon:'star',size:11,radius:5});
    }else{
      const barW=Math.min(110,Math.max(54,rightBarW-120)),bx0=x+w-barW;
      this.text('收集 '+found+'/'+totalCards+(ms?' · 里程碑 '+ms.have+'/'+ms.need:''),bx0-8,y+13,11,C.goldHi,750,'right',Math.max(80,rightBarW-barW-10));
      this.rect(bx0,y+10,barW,6,'rgba(154,205,240,.16)',3);
      if(found>0)this.rect(bx0,y+10,Math.max(4,barW*(found/totalCards)),6,this.grad(bx0,0,bx0+barW,0,[[0,C.cyan],[1,C.goldHi]]),3);
    }

    const allCards=collection.map(id=>R.relics.decorate(R.evolution.decorate(R.kit.describe(id)))).sort((a,b)=>a.tier-b.tier);
    const list=allCards.filter(c=>filter==='all'||c.kind.startsWith(filter));
    const bodyY=y+34,bodyH=fullH-34,gap=12,leftW=Math.round((w-gap)*.65),inspX=x+leftW+gap,inspW=w-leftW-gap;
    const selCard=list.find(c=>c.id===this.cupCodexPick)||list.find(c=>discovered.has(c.id))||list[0];
    if(selCard)this.cupCodexPick=selCard.id;

    const cols=leftW>=460?4:3,cg=8,cw=(leftW-cg*(cols-1)-8)/cols,ch=Math.max(84,Math.min(104,bodyH*.45));
    const totalH=Math.ceil(list.length/cols)*(ch+cg)+4;
    this.scrollArea('cup-codex-grid',x,bodyY,leftW,bodyH,totalH,yy=>{
      list.forEach((c,i)=>{
        const bx=x+(i%cols)*(cw+cg),by=yy+Math.floor(i/cols)*(ch+cg);
        if(by+ch<=bodyY||by>=bodyY+bodyH)return;
        const on=discovered.has(c.id),sel=selCard?.id===c.id,ink=c.roleColor;
        const gold=c.tier>=4,risk=c.kind==='被动·契约',r=7.5;
        if(on){
          const stamp=c.active?{icon:'bolt',color:C.green}:R.archetypes[c.tags?.[0]];
          require('./cup-gallery-art').cardFace(this,c,bx,by,cw,ch,sel,stamp);
        }else{
          const bg=gold?'#221b11':risk?'#211419':'#0f1c2b';
          this.rect(bx,by,cw,ch,bg,r,sel?C.goldHi:this.alpha(ink,.28),sel?1.5:1);
          this.rect(bx+4,by+4,cw-8,ch-8,null,5,this.alpha(ink,.16),.85);
          const cx0=bx+cw/2,cy0=by+ch*.43,ds=Math.min(14,cw*.18);
          g.save();g.translate(cx0,cy0);g.rotate(Math.PI/4);
          this.rect(-ds,-ds,ds*2,ds*2,'rgba(6,13,22,.68)',2.5,this.alpha(ink,.38),.95);g.restore();
          this.icon(gold?'trophy':risk?'bolt':'lock',cx0,cy0,12,this.alpha(ink,.58));
          this.text('#'+String(allCards.indexOf(c)+1).padStart(2,'0'),bx+7,by+12,9,this.alpha(ink,.58),700,'left');
          this.text(c.kind,cx0,by+ch-13,10,this.alpha(ink,.76),750,'center',cw-10);
        }
        this.buttons.push({id:'codex-card-'+c.id,label:on?c.name:c.kind,x:bx,y:by,w:cw,h:ch,onClick:()=>{this.cupCodexPick=c.id;a.requestDraw();}});
      });
    });

    if(selCard){
      const unlocked=discovered.has(selCard.id),st=TRIAL_STYLE[selCard.kind]||TRIAL_STYLE['球路'];
      if(unlocked){
        this.cupTrialCard(selCard,inspX,bodyY,inspW,bodyH,{selected:true,index:0});
      }else{
        this.kineticBlade(inspX,bodyY,inspW,bodyH,{slantL:4,accent:st.ink,accentWidth:2,top:'#1d3145',bot:'#0d1a29'});
        const bw=Math.min(inspW-34,116),bh=Math.min(bodyH*.48,128);
        g.save();g.translate(inspX+(inspW-bw)/2,bodyY+14);
        this.cupTrialCardBack(bw,bh,8,selCard.kind);
        g.restore();
        const ty=bodyY+bh+28,px=inspX+14,pw=inspW-28;
        this.text('尚未收录 · '+selCard.kind,inspX+inspW/2,ty,14.5,st.ink,850,'center',pw);
        const archNames=(selCard.tags||[]).map(t=>R.archetypes?.[t]?.name).filter(Boolean).join(' / ');
        if(archNames)this.text('流派 · '+archNames,inspX+inspW/2,ty+19,11,C.sub,700,'center',pw);
        const source=selCard.tier===6?'隐藏卡 · 获得后揭晓':selCard.skill?'携带对应角色技能时出现':selCard.relic?'试炼胜场、藏宝室或黑市挑战':'胜场奖励或藏宝室';
        const boxY=ty+32,boxH=Math.max(42,bodyY+bodyH-boxY-12);
        this.inkInset(px,boxY,pw,boxH,{color:st.ink,radius:6});
        this.fitWrap(source,px+10,boxY+12,pw-18,boxH-12,C.sub,{size:11.5,min:10,weight:650,lead:1.35});
      }
    }
  };
};
