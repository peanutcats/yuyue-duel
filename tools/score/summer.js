'use strict';
// Eight fragments of a single D-major piano phrase. The title cards add
// notes in pairs. Only the final confession supplies the last two notes.
const {player}=require('./voices');
const melody=[69,74,76,78,76,71,69,66,67,71,76,74,73,69,64,62];
const gaps=[.24,.43,.19,.51,.26,.32,.26,.54,.27,.27,.44,.24,.38,.42,.31,.62];
const counts=[2,4,6,8,10,12,14,16];
function theme(count,rate) {
  if(!counts.includes(count))throw Error('Invalid chapter length');
  const voice=player(rate);
  const seconds=gaps.slice(0,count).reduce((a,b)=>a+b,0)+.8;
  const pair=[new Float32Array(Math.ceil(seconds*rate)),new Float32Array(Math.ceil(seconds*rate))];
  function add(at,instrument,pitch,len,vol,pan) {
    const samples=voice(instrument,pitch,len),start=Math.round(at*rate);
    for(const [c,ch] of pair.entries()){
      const gain=vol*Math.sqrt(.5*(1+(c?pan:-pan)));
      for(let i=0;i<samples.length&&i+start<ch.length;i++)ch[start+i]+=gain*samples[i];
    }
  }
  let at=0;
  for(let i=0;i<count;i++) {
    const pitch=melody[i],last=i===count-1;
    const weight=[.84,1,.68,.97][i%4];
    add(at,'felt',pitch,last?1.22:gaps[i]+.36,weight,-.12);
    if(count>=6&&i%4===1)add(at+.014,'harp',pitch-12,.95,.23,.31);
    if(count>=10&&i%4===0)add(at,'piano',[50,47,43,45][i/4],1.35,.32,-.32);
    if(count>=14&&i%4===3)add(at+.028,'vibes',pitch,.78,.13,.44);
    if(count===16&&last)for(const n of [50,57,66])add(at,'bow',n,1,.17,(n-57)/22);
    at+=gaps[i];
  }
  let peak=0;
  for(const ch of pair)for(let i=0;i<ch.length;i++){
    ch[i]*=Math.min(1,i/32,(ch.length-i-1)/(.28*rate));
    peak=Math.max(peak,Math.abs(ch[i]));
  }
  for(const ch of pair)for(let i=0;i<ch.length;i++)ch[i]*=.37/peak;
  const mono=Float32Array.from(pair[0],(v,i)=>(v+pair[1][i])*.5);
  return {mono,pair};
}
module.exports={counts,melody,theme};
