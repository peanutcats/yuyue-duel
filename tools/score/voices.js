'use strict';
const palette=require('./palette');
const tau=2*Math.PI;
const drumLength={kick:.32,deep:.43,club:.34,soft:.32,snare:.24,fat:.27,snap:.19,brush:.24,rim:.14,
  stick:.15,hat:.101,open:.27,pedal:.085,tick:.097,ride:.63,crash:1.9,shaker:.14,tamb:.22,
  clap:.23,clave:.138,bongo:.21,conga:.28,high:.23,tom:.38,cajon:.29,frame:.39};
function sampled(kind,midi,seconds,rate) {
  const drum=!!palette.percussion[kind],bank=palette.load();
  const reference=drum?0:palette.instruments[kind].slice(1).reduce((a,b)=>Math.abs(midi-b)<Math.abs(midi-a)?b:a);
  const src=bank[drum?kind:kind+reference];
  const ratio=palette.rate/rate*2**((midi-reference)/12);
  const release=drum?.039:['mute','cello','upright'].includes(kind)?.059:['piano','felt','harp','box','vibes'].includes(kind)?.25:.112;
  const duration=Math.min(drum?drumLength[kind]:seconds+release,(src.length-2)/ratio/rate);
  const data=new Float32Array(Math.floor(duration*rate));
  let e=0;
  for(let i=0;i<data.length;i++){
    const pos=i*ratio,j=Math.floor(pos),frac=pos-j;
    let v=src[j]+(src[j+1]-src[j])*frac;
    const t=i/rate;
    v*=Math.min(1,(duration-t)/Math.min(release,duration*.45));
    if(!drum&&t<.12)e+=v*v;
    data[i]=v;
  }
  // Keep touch and pitch variation but tame differences between neighbouring samples.
  if(!drum){
    const trim=Math.max(.57,Math.min(1.45,.316/Math.sqrt(e/Math.min(.12*rate,data.length))));
    for(let i=0;i<data.length;i++)data[i]*=trim;
  }
  return data;
}
const envelope={
  electric:[.003,.062],sub:[.008,.08],bow:[.115,.34],pad:[.23,.49],strings:[.018,.09],
  horn:[.026,.12],pulse:[.004,.075],organ:[.01,.093],flute:[.031,.105],melodica:[.03,.087],
};
function synthetic(kind,midi,seconds,rate) {
  const [attack,release]=envelope[kind], f=440*2**((midi-69)/12);
  const data=new Float32Array(Math.ceil((seconds+release)*rate));
  let seed=7919*midi+127,wind=0;
  for(let i=0;i<data.length;i++){
    const t=i/rate,p=tau*f*t;
    const a=Math.min(1,t/Math.min(attack,seconds*.45)),r=Math.min(1,(data.length-i)/rate/release);
    let env=a*(2-a)*r*r,v=0;
    switch(kind) {
      case 'electric':
      case 'sub': {
        const bite=kind==='electric',pluck=Math.exp(-t*(bite?6.8:13));
        v=.66*Math.sin(p+.22*(1-Math.exp(-t*64)))+(.19+.16*pluck)*Math.sin(2*p)+
          (bite?.17:.045)*Math.sin(3*p)*pluck+(bite?.095:.025)*Math.sin(5*p)*Math.exp(-t*18);
        env*=Math.exp(-t*(bite?1.7:.56)); break;
      }
      case 'bow':
      case 'strings':
      case 'pad': {
        const short=kind==='strings',airy=kind==='pad';
        const wave=.19*Math.sin(tau*4.92*t)*Math.min(.8,t*1.8);
        for(const cents of [-6,0,5]) {
          const q=p*2**(cents/1200)+wave*(1+cents*.06)+cents*.123;
          v+=.19*Math.sin(q)+.069*Math.sin(2*q)+.039*Math.sin(3*q);
          if(!airy)v+=.031*Math.sin(4*q)+.024*Math.sin(5*q)+.015*Math.sin(7*q)+.011*Math.sin(8*q);
        }
        env*=short?Math.exp(-t*4.7):.88+.12*Math.sin(t*5);break;
      }
      case 'horn': {
        const q=p-.68*(1-Math.exp(-t*26))+.11*Math.sin(tau*5.12*t)*Math.min(1,t*2);
        const breath=Math.min(1,t/.063)*Math.exp(-t*2.1);
        v=.46*Math.sin(q)+.16*Math.sin(q*1.004)+.27*Math.sin(2*q)+.127*Math.sin(3*q)
          +breath*(.13*Math.sin(4*q)+.084*Math.sin(5*q)+.077*Math.sin(6*q));
        env*=.69+.31*Math.exp(-t*2.35);break;
      }
      case 'pulse':
        v=.54*Math.sin(p+.7*Math.exp(-t*12)*Math.sin(p*2))+
          .19*Math.sin(1.007*p)+.17*Math.sin(3*p)*Math.exp(-t*7);
        env*=Math.exp(-t*3.72);break;
      case 'organ':
        v=.39*Math.sin(p)+.22*Math.sin(2*p)+.18*Math.sin(1.5*p)+.065*Math.sin(4*p);
        env*=.87+.13*Math.sin(38*t);break;
      case 'flute':
      case 'melodica': {
        const reed=kind==='melodica';
        const vib=.0039*f/5.1*Math.sin(tau*5.1*t)*(1-Math.exp(-t*3.7));
        const q=p+vib-.00145*f*(1-Math.exp(-t*28));
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        wind+=.36*(seed/2147483648-1-wind);
        v=.5*Math.sin(q)+.15*Math.sin(2*q)+(reed?.17:.052)*Math.sin(3*q)+
          (reed?.074:.015)*Math.sin(5*q)+wind*(.023+.14*Math.exp(-t*32));
        env*=.82+.18*Math.cos(t*3.1);break;
      }
      default:throw Error('Unknown instrument '+kind);
    }
    data[i]=v*env;
  }
  return data;
}
function player(rate){
  const cache=new Map();
  return (kind,midi,length)=>{
    const key=kind+'/'+midi+'/'+length.toFixed(4);
    if(!cache.has(key))cache.set(key,(envelope[kind]?synthetic:sampled)(kind,midi,length,rate));
    return cache.get(key);
  };
}
module.exports={player};
