'use strict';
// All music is rendered offline. Voices ringing past the last bar fold back
// into the first, including the send to the room and tempo delays.
const { RATE }=require('../js/soundtrack');
const { arrangement }=require('./score/arrange');
const { player }=require('./score/voices');
const { percussion }=require('./score/palette');
const charts=require('./score/charts');

function render(id,rate=RATE) {
  const score=arrangement(id),tr=score.track,beat=60/tr.bpm,n=Math.round(tr.duration*rate);
  const voice=player(rate),room=charts[id].space;
  const left=new Float32Array(n),right=new Float32Array(n),sendL=new Float32Array(n),sendR=new Float32Array(n);
  const duck=new Float32Array(n);
  const pump=({neon:.32,online:.18,clutch:.14,rally:.12,arena:.09})[id]||0;
  for(const event of score.events){
    if(!pump||!['kick','club','deep'].includes(event.instrument)) continue;
    const start=Math.round(event.at*beat*rate),length=Math.round(.56*beat*rate);
    for(let i=0;i<length;i++){
      const j=(start+i)%n;
      duck[j]=Math.max(duck[j],pump*Math.min(1,i/(.008*rate))*(1-i/length)**2);
    }
  }
  for(const e of score.events) {
    const data=voice(e.instrument,e.midi,e.length*beat),start=Math.round(e.at*beat*rate);
    const l=Math.sqrt((1-e.pan)*.5)*e.gain,r=Math.sqrt((1+e.pan)*.5)*e.gain;
    const drum=!!percussion[e.instrument],send=drum?.21:e.midi<49?.12:1;
    for(let i=0;i<data.length;i++){
      const j=(start+i)%n,v=data[i]*(drum?1:1-duck[j]);
      left[j]+=v*l;right[j]+=v*r;
      sendL[j]+=v*l*send;sendR[j]+=v*r*send;
    }
  }
  // Different lengths on the two sides, with a damped cross-feed. Start
  // each comb in the preceding bar so there is no empty room at sample zero.
  for(const [index,delay] of [.0297,.0371,.0437,.0531].entries()){
    const d=Math.round(delay*rate),d2=Math.round((delay+.0021+index*.0013)*rate);
    const l=new Float32Array(d),r=new Float32Array(d2);
    let a=0,b=0;
    const feedback=.39+.27*room,wet=.073*room;
    const preroll=Math.ceil(2*rate);
    for(let i=0;i<preroll+n;i++){
      const j=(i-preroll+n)%n,il=i%d,ir=i%d2;
      a+=.49*(l[il]-a);b+=.49*(r[ir]-b);
      if(i>=preroll){left[j]+=a*wet;right[j]+=b*wet;}
      l[il]=sendR[j]+feedback*(.83*a+.17*b);
      r[ir]=sendL[j]+feedback*(.82*b-.18*a);
    }
  }
  for(const [delay,level] of [[.75,.106],[1.5,.057],[2.25,.027]]) {
    const d=Math.round(beat*delay*rate);
    for(let i=0;i<n;i++){
      const j=(i-d+n)%n;
      left[i]+=sendR[j]*level*room;right[i]+=sendL[j]*level*room;
    }
  }
  let energy=0,peak=0;
  for(const ch of [left,right]){
    let dc=0;
    for(const v of ch)dc+=v;
    dc/=n;
    for(let i=0;i<n;i++){
      const v=ch[i]=Math.tanh((ch[i]-dc)*1.9);
      peak=Math.max(peak,Math.abs(v));energy+=v*v;
    }
  }
  const gain=Math.min(.605/peak,.099/Math.sqrt(energy/(2*n)));
  for(let i=0;i<n;i++){
    const g=gain*Math.min(1,i/(rate*.0015),(n-1-i)/(rate*.0015));
    left[i]*=g;right[i]*=g;
  }
  return {...score,rate,channels:[left,right],peak:peak*gain};
}
function wav(channels,rate=RATE) {
  const n=channels[0].length,count=channels.length,data=Buffer.alloc(44+n*count*2);
  data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);
  data.writeUInt16LE(1,20);data.writeUInt16LE(count,22);data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*count*2,28);
  data.writeUInt16LE(count*2,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(n*count*2,40);
  for(let i=0;i<n;i++)for(let c=0;c<count;c++)data.writeInt16LE(Math.round(Math.max(-1,Math.min(1,channels[c][i]))*32767),44+(i*count+c)*2);
  return data;
}
module.exports={arrangement,render,wav};
