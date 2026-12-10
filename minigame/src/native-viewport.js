'use strict';

const SETTLE_MS=120, IDLE_MS=1500;
const sameSize=(a,b)=>!!a&&!!b&&a.W===b.W&&a.H===b.H;
const sameLayout=(a,b)=>sameSize(a,b)&&['dpr','top','bottom','left','right'].every(k=>a[k]===b[k])
  && ['left','top','right','bottom'].every(k=>a.nativeMenu?.[k]===b.nativeMenu?.[k]);
const isWindow=(w,h)=>Number.isFinite(w)&&Number.isFinite(h)&&w>=160&&h>=120;
const mobileHosts=new Set(['ios','android','ohos']);

// The first canvas is the display surface. Its pixel dimensions are outputs,
// never a measurement of the logical game window.
class NativeViewport {
  constructor(platform){
    this.platform=platform;
    const sample=platform.measureWindow();
    this.host=sample.host;
    const {window:v,screen}=sample;
    const fallback=screen&&this.mobile?screen:{W:700,H:380};
    const start=this.accepts(v,screen,this.mobile)?v:fallback;
    this.current=platform.windowLayout(sample,start,null);
    this.landscape=this.current.W>this.current.H?this.current:null;
    this.screen=screen;
    this.fullscreen=sameSize(v,screen);
    this.canRequest=true;this.rebind=false;
    this.mark(null,platform.now());
  }
  get mobile(){return mobileHosts.has(this.host);}
  accepts(size,screen,landscapeOnly){
    if(!size||!isWindow(size.W,size.H))return false;
    if(!landscapeOnly)return true;
    if(size.W<=size.H)return false;
    // A newer *event* may precede the new screen dimensions. Only use the
    // physical screen as a bound when both numbers came from the same read.
    if(this.mobile && screen && (size.W>screen.W+2 || size.H>screen.H+2))return false;
    const old=this.landscape;
    if(old&&!sameSize(old,size)){
      // Screen bounds can lag or be absent on an older base library. An
      // axis multiplied by the device pixel ratio is not a logical resize.
      const scale=this.current.dpr;
      if(scale>1 && (Math.abs(size.W-old.W*scale)<1 || Math.abs(size.H-old.H*scale)<1) &&
          !sameSize(size,screen))return false;
      if(!screen && size.H===old.W)return false;
      if(this.fullscreen && sameSize(screen,this.screen) && scale>1){
        const scaledWidth=size.H===old.H && Math.abs(size.W-old.W/scale)<1;
        const scaledHeight=size.W===old.W && Math.abs(size.H-old.H/scale)<1;
        if(scaledWidth||scaledHeight)return false;
      }
    }
    return true;
  }
  mark(kind,now){
    if(kind==='share'||kind==='show'){
      this.recovering=!!this.landscape;this.expected=null;
      if(this.landscape)this.current=this.landscape;
      this.requested=false;this.canRequest=kind==='show';
    }
    if(kind==='orientation')this.interrupted=true;
    this.next=now;this.interval=SETTLE_MS;this.pending=null;
  }
  sample(now,event){
    const platform=this.platform,raw=platform.measureWindow(event);
    this.host=raw.host||this.host;
    // IDE/desktop windows really can be portrait. On older hosts without
    // a platform tag, a bare resize notification is also used for rotation.
    const current=this.current;
    const protectUnknown=this.recovering&&!this.host&&(!event||raw.sizeEvent);
    const strict=this.mobile||protectUnknown;
    const offered=raw.event, reported=raw.window;
    const bounds=raw.screen||this.screen;
    const eventBounds=sameSize(offered,reported)?bounds:null;
    let candidate=null,fromEvent=false;
    if(this.accepts(offered,eventBounds,strict)){
      // A restored landscape event can precede its getter. A portrait or
      // square sheet cannot invalidate an accepted landscape event.
      candidate=offered;fromEvent=true;
      this.expected=sameSize(offered,reported)?null:{size:offered,previous:reported};
    }else if(!raw.sizeEvent && this.accepts(reported,bounds,strict)){
      if(this.expected && (sameSize(reported,this.expected.size)||!sameSize(reported,this.expected.previous)))this.expected=null;
      if(!this.expected){candidate=reported;fromEvent=!!event&&!strict;}
    }
    if(!candidate){
      this.pending=null;this.interrupted=true;
      if(this.recovering&&reported&&reported.W<=reported.H)this.expected=null;
      this.backoff(now,480);
      if(this.mobile && this.canRequest && !this.requested && reported && reported.H>reported.W){
        this.requested=true;
        try{platform.wx.setDeviceOrientation?.({value:'landscape',fail() {}});}catch(_){}
      }
      return null;
    }
    const next=platform.windowLayout(raw,candidate,current);
    if(!this.mobile&&(this.host||fromEvent))this.recovering=false;
    // A dismissible sheet does not always send onHide/onShow. When the
    // drawable returns in that path, bind it once even at the same size.
    if(this.interrupted){
      this.interrupted=false;this.rebind=true;
    }
    const changed=!sameLayout(next,current);
    // An event is explicit. Silent native corrections must be observed twice,
    // in separate frames, so a single transitional reading never resizes a match.
    if(changed&&!fromEvent && (!sameLayout(next,this.pending)||now-this.pendingAt<SETTLE_MS)){
      if(!sameLayout(next,this.pending)){this.pending=next;this.pendingAt=now;}
      this.next=now+SETTLE_MS;this.interval=SETTLE_MS;
      return null;
    }
    if(raw.screen&&sameSize(candidate,reported)){
      this.screen=raw.screen;this.fullscreen=sameSize(candidate,raw.screen);
    }
    if(!changed){this.pending=null;this.backoff(now);return null;}
    this.current=next;if(next.W>next.H)this.landscape=next;
    this.pending=null;this.next=now+SETTLE_MS;this.interval=SETTLE_MS;
    return next;
  }
  backoff(now,max=IDLE_MS){
    this.next=now+Math.min(this.interval,max);this.interval=Math.min(max,this.interval*2);
  }
}
module.exports={NativeViewport,isWindow,sameSize};
