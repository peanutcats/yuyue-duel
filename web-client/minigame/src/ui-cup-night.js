'use strict';
const art=require('./cup-night-art');
const illustration=require('./cup-illustrations');

module.exports=function install(UI,C,PAD,layout){
  const P=UI.prototype;
  P.cupMarket=function(run,offer,b){
    const a=this.app,Y=this.YY,R=Y.CupTrial,n=offer.round,prize=offer.status==='prize';
    const {x,y,w,h,foot}=b,safe=0,pw=Math.min(w*.24,h*.72),tx=x+pw+13,tw=w-pw-13;
    if(this.marketPick?.run!==run||this.marketPick.round!==n)this.marketPick={run,round:n,pair:[]};
    const pick=this.marketPick.pair;
    art.portrait(this,x,y,pw,h);
    this.text(prize?'选择两张奖励':'夜枭装备的卡牌',tx,y+13,16,C.goldHi,900,'left',tw*.46);
    this.text(prize?'已选 '+pick.length+' / 2':'技能  '+Y.kitNames(offer.kit,true),tx+tw,y+13,12.5,C.cyan,800,'right',tw*.54);
    const temp=[...R.buildOf(run).cards].some(id=>R.relics.temporary[id]);
    const sets=R.relics.combos(run),height=h-(prize?32:56),rh=height/3;
    const r=Math.min(27,rh*.36),lx=tx+r*2+20,room=tx+tw-lx-(prize?32:10);
    const rows=offer.hand.map(id=>{
      const card=R.describe(id,run);
      let size=13,lines;
      do {
        lines=this.lines(card.desc,room,size,650);
        if(lines.length*size*1.3+31<=rh||size<=11.5)break;
        size-=.5;
      }while(true);
      return {card,size,lines,step:Math.max(rh,lines.length*size*1.3+31)};
    });
    this.scrollArea('cup-goods-'+n+'-'+offer.status,tx,y+32,tw,height,rows.reduce((sum,row)=>sum+row.step,0),top=>{
      for(const [i,{card:c,size,lines,step}] of rows.entries()){
        const sy=top+1,cy=top+(step-4)/2,sel=pick.includes(c.id),tone=c.roleColor;
        top+=step;
        this.rect(tx,sy,tw,step-6,sel?'#153b41':'#0e2033',8,this.alpha(sel?C.green:tone,sel?.98:.48),sel?2:1);
        this.circle(tx+r+10,cy,r,this.alpha(tone,.13),this.alpha(tone,.63),1);
        illustration.draw(this,c,tx+r+10,cy,r*1.95);
        const ty=cy-lines.length*size*.65-1;
        this.text(c.role+' · '+c.name,lx,ty,13.5,tone,850,'left',room*.56);
        const set=sets.find(s=>s.missing.includes(c.id));
        if(set){
          const count=set.count+set.missing.filter(id=>pick.includes(id)).length;
          this.text(set.name+' '+count+'/'+set.ids.length,lx+room,ty,11.5,count===set.ids.length?C.green:C.sub,750,'right',room*.42);
        }
        lines.forEach((line,j)=>this.text(line,lx,ty+18+j*size*1.3,size,C.text,650));
        if(prize){
          this.circle(tx+tw-17,cy,9,sel?C.green:'#061122',sel?C.green:C.sub,1);
          if(sel)this.icon('check',tx+tw-17,cy,12,'#0d3037');
          this.buttons.push({id:'cup-goods-'+i,label:c.name,x:tx,y:sy,w:tw,h:step-6,onClick:()=>{
            if(sel)pick.splice(pick.indexOf(c.id),1);
            else if(pick.length<2)pick.push(c.id);
            else this.P.toast('先取消一张已选卡');
            a.requestDraw();
          }});
        }
      }
    },{fade:false});
    if(!prize)this.text('赢了任选两张，输掉或退出随机失去一张常驻卡。'+(temp?'单场卡赛后消失。':''),tx,y+h-10,tw<425?11.5:13,'#ffbe96',800,'left',tw);
    this.button('cup-market-build','查看构筑',x,foot,pw,41,()=>a.show('cupBuild'),{icon:'cards',size:12});
    if(!prize)this.button('cup-market-skip','离开',tx,foot,tw*.42,41,()=>a.cupMarketChoice(run,n,true),{size:13});
    const offset=prize?0:tw*.42+8;
    this.button(prize?'cup-market-take':'cup-market-play',prize?'收下两张':'挑战夜枭',tx+offset,foot,tw-offset-safe,41,()=>{
      if(prize)a.cupMarketTake(run,n,pick);
      else a.cupMarketChoice(run,n,false);
    },{icon:prize?'check':'play',primary:true,size:15,disabled:prize&&pick.length!==2});
  };
  P.cupMarketResult=function(r,tag){
    const a=this.app,R=this.YY.CupTrial,run=tag.run,t=R.relics.record(run);
    this.header('黑市挑战','',()=>a.returnFromResult());
    const {x,y,w,h,foot}=layout(this,PAD),pw=Math.min(w*.35,h*.72),cx=x+(w+pw)/2;
    art.portrait(this,x,y,pw,h);
    this.text(r.won?'挑战成功':'挑战失败',cx,y+h*.22,23,C.goldHi,900,'center',w-pw-24);
    this.text(r.score.join('   :   '),cx,y+h*.49,38,C.text,900,'center');
    if(t?.lost)this.text('失去「'+R.describe(t.lost,run).name+'」',cx,y+h*.77,16,'#ffad8e',800,'center',w-pw-24);
    if(r.won)tag.merchant.hand?.forEach((id,i)=>illustration.draw(this,R.describe(id,run),cx+(i-1)*68,y+h*.78,Math.min(h*.23,60)));
    this.button('result-menu',r.won?'选取两张奖励':'返回试炼',x,foot,w,41,()=>a.returnFromResult(),{primary:true,icon:'next'});
  };
};
