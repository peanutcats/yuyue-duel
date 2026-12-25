'use strict';

const {T}=require('./ui-guide-theme');

module.exports=function install(UI){
  UI.prototype.gearBench=function(pr,hud){
    const d=pr.gearDrill,pair=d.pair;
    const w=Math.min(hud.w,560),x=hud.x,y=hud.y+hud.h+7,actionW=144;
    const action=d.button,cw=(w-actionW-12)/2;
    this.rect(x,y,w,52,'#10283af5',7,'#85c5ce');
    for(const i of [0,1]){
      const bx=x+6+i*cw,visible=i<=d.index;
      this.rect(bx,y+10,2,32,i?T.gold:T.cyan,1);
      this.text(d.label(i),bx+9,y+15,12,T.sub,750,'left',cw-13);
      this.text(visible?pair.compare+' '+d.results[i]+' '+pair.unit:'下一件试打',bx+9,y+36,13,visible?T.text:T.dim,800,'left',cw-12);
    }
    this.button('gear-'+action.id,action.label,x+w-actionW-5,y+6,actionW,40,()=>{
      if(this.app.practice===pr)pr.continueGear();
    },{primary:true,icon:action.icon,size:13});
  };

  UI.prototype.lessonStaminaGauge=function(pr,x,y,w){
    const {C}=this.YY,value=pr.player.stamina,low=C.STAM_LOW||C.STAM_FRESH/2;
    const color=value<low?T.red:value<C.STAM_FRESH?T.gold:T.green;
    this.rect(x,y,w,4,'#081620',2);
    this.rect(x,y,w*value/C.STAM_MAX,4,color,2);
    for(const threshold of [low,C.STAM_FRESH])
      this.rect(x+w*threshold/C.STAM_MAX,y-1,1,6,'#fff5d9',0);
  };
};
