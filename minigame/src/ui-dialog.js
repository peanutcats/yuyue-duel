'use strict';

// WeChat supplies the text keyboard. Choices, validation and touch targets
// belong to the same canvas as the rest of the game.
module.exports=function install(UI,C){
  const P=UI.prototype;
  P.openDialog=function(options){
    this.closeDialog();
    this.P.resultNativeAd?.hide();
    this.activeDialog={...options,value:options.value??'',error:'',openedAt:this.P.now()/1000};
    this.app.input?.releaseAll();this.buttons=[];this.regions=[];
    this.hideUserInfoButton?.();this.app.requestDraw();
    if(options.input)this.editDialogField();
  };
  P.stopDialogKeyboard=function(){
    this.activeDialog?.stopKeyboard?.();
  };
  P.closeDialog=function(){
    if(!this.activeDialog)return;
    this.stopDialogKeyboard();
    this.activeDialog=null;this.buttons=[];this.regions=[];this.pointers.clear();
    this.app.requestDraw();this.syncUserInfoButton?.();
  };
  P.submitDialog=function(d=this.activeDialog){
    if(!d||d!==this.activeDialog)return;
    const error=d.validate?.(d.value);
    if(error){d.error=error;this.app.requestDraw();return;}
    this.closeDialog();d.submit?.(d.value);
  };
  P.editDialogField=function(){
    const d=this.activeDialog, wx=this.P.wx;
    if(!d?.input||d.stopKeyboard)return;
    if(!wx.showKeyboard){d.error='当前环境无法打开键盘';this.app.requestDraw();return;}
    let listening=true;
    const input=e=>{if(listening && this.activeDialog===d){d.value=String(e?.value??d.value);d.error='';this.app.requestDraw();}};
    const finish=e=>{if(listening && this.activeDialog===d){input(e);detach();}};
    const detach=()=>{
      if(!listening)return;
      listening=false;
      wx.offKeyboardInput?.(input);wx.offKeyboardConfirm?.(finish);wx.offKeyboardComplete?.(finish);
      d.stopKeyboard=null;
    };
    d.stopKeyboard=()=>{detach();wx.hideKeyboard?.({});};
    wx.onKeyboardInput?.(input);wx.onKeyboardComplete?.(finish);wx.onKeyboardConfirm?.(finish);
    const failed=()=>{if(!listening)return;detach();if(this.activeDialog===d){d.error='键盘未打开，点输入框重试';this.app.requestDraw();}};
    try{wx.showKeyboard({defaultValue:d.value,maxLength:d.maxLength,multiple:false,confirmHold:false,confirmType:'done',fail:failed});}
    catch(_){failed();}
  };
  P.drawDialog=function(){
    const d=this.activeDialog,col=d.danger?C.orange:C.gold;
    const enter=this.P.web?.reducedMotion?.()?1:this.easeOut((this.now-d.openedAt)/.16);
    const bodyHeight=d.bodyHeight??42;
    const w=Math.min(404,this.W-44),h=d.input?206:133+bodyHeight,x=(this.W-w)/2,y=Math.max(this.capB+2,(this.H-h)/2);
    this.buttons=[];this.regions=[];
    this.rect(-this.originX/this.scale,-this.originY/this.scale,this.v.W/this.scale,this.v.H/this.scale,this.alpha('#040b13',.55+enter*.27),0);
    this.buttons.push({id:'dialog-scrim',x:0,y:0,w:this.W,h:this.H,disabled:true});
    this.kineticBlade(x,y,w,h,{slantL:5,accent:col,top:'#253e52',bot:'#102234',accentWidth:3});
    this.rect(x+21,y+1,18+28*enter,2,col,0);
    this.circle(x+37,y+39,18,this.alpha(col,.11),this.alpha(col,.38));
    this.icon(d.icon||'info',x+37,y+39,19,col);
    this.text(d.title,x+66,y+39,22,C.text,850,'left',w-89);
    this.rect(x+20,y+65,w-40,1,C.line,0);
    if(d.input){
      this.rect(x+20,y+80,w-40,43,'#0c1b2a',5,this.alpha(d.error?C.red:col,.63));
      this.text(d.value||d.placeholder,x+32,y+102,16,d.value?C.text:C.dim,600,'left',w-65);
      this.buttons.push({id:'dialog-field',label:d.placeholder,x:x+20,y:y+80,w:w-40,h:43,onClick:()=>this.editDialogField()});
      this.text(d.error||d.body,x+21,y+138,12,d.error?C.red:C.dim,600,'left',w-42);
    }else if(d.drawBody)d.drawBody(x+21,y+71,w-42,bodyHeight);
    else this.fitWrap(d.body,x+22,y+86,w-44,bodyHeight,C.sub,{size:15,min:13,lead:1.38});
    const by=y+h-54,bw=(w-52)/2;
    this.button('dialog-cancel',d.cancel||'取消',x+21,by,bw,36,()=>this.closeDialog(),{size:14,primary:!!d.preferCancel});
    this.button('dialog-submit',d.action,x+31+bw,by,bw,36,()=>this.submitDialog(d),{size:14,primary:!d.danger&&!d.preferCancel,danger:!!d.danger});
  };
  P.notify=function(message){
    this.feedback={text:String(message),until:this.P.now()+2200};this.app.requestDraw();
  };
  P.drawFeedback=function(now){
    const f=this.feedback;
    if(!f)return;
    if(now>=f.until){this.feedback=null;return;}
    const w=Math.min(this.W-48,Math.max(142,this.measure(f.text,14,650)+52));
    const lines=this.lines(f.text,w-42,14,650).slice(0,3),h=19*lines.length+16;
    const x=(this.W-w)/2,y=this.H-h-(this.app.screen==='result'?72:15),g=this.g;
    g.save();g.globalAlpha=Math.min(1,(f.until-now)/160);
    this.rect(x,y,w,h,'#162c3f',6,'#577388');this.rect(x,y+6,3,h-12,C.gold,1);
    this.icon('info',x+16,y+h/2,14,C.gold);
    lines.forEach((line,i)=>this.text(line,x+29,y+17+i*19,14,C.text,650));
    g.restore();
  };
};
