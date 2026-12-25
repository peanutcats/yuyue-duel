'use strict';
// Offline review only. The previews use the same packaged clips and mixer as play.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { wav } = require('../sound-design');
const render = require('./render-court');
const cast = require('./effort-cast.json');
const art = path.resolve(__dirname, '../../assets/characters/painted');
const {characters} = require(path.join(art,'manifest.json'));
const actions = [
  ['平抽', '-drive', 'drive'], ['高远', '-clear', 'clear'], ['重杀', '', 'smash'],
  ['跳杀', '-jump', 'smash', {highSmash:true}], ['救球', '-save', 'lift', {lowSave:true}],
];
function stroke(A, at, charId, shot, extra={}) {
  const e = {p:0, charId, shot, hitId:2, rally:6, q:.96, impactForce:.94, ...extra};
  const power = shot === 'smash';
  return [
    [at-.105, '挥拍', ()=>A.swing(power||shot==='drive'?'smash':'clear',shot,e.p)],
    [at, shot, ()=>A.hit(e.lowSave ? .35 : e.q,power,e,1,e.p===0)],
  ];
}
function rally(A) {
  // Keep the quiet in-between contacts. Both opponents use the normal selector.
  const hits = [
    [.22,'sserve',{serve:true}], [.85,'lift'], [2.03,'smash',{highSmash:true}],
    [2.46,'block',{save:true,q:.44,impactForce:.42}], [3.03,'net'], [3.64,'lift'],
    [5.12,'clear'], [6.54,'drive'], [6.98,'drive'], [7.38,'drive'],
    [7.78,'drive'], [8.30,'lift',{lowSave:true,impactForce:.74}], [9.66,'smash'], [10.15,'block',{save:true,q:.38,impactForce:.45}],
    [10.78,'net'], [11.42,'lift'], [12.81,'smash',{highSmash:true}],
  ];
  return [...hits.flatMap(([at,shot,extra],i) => {
    const p = i%2;
    return stroke(A,at,p?'canglan':'lingfeng',shot,{p,hitId:i+48,rally:i,...extra});
  }),[13.22,'落球',()=>A.floor()],[13.28,'得分',()=>A.point(true)]];
}
module.exports = function review(output, effects) {
  const encode = buf=>buf.toString('base64');
  const match = render(effects,14.45,rally);
  assert.ok(match.peak<.92);
  fs.writeFileSync(path.join(output,'effort-rally.wav'),wav(match.samples));
  fs.writeFileSync(path.join(output,'effort-rally.json'),JSON.stringify(match.played,null,2)+'\n');
  const players=Object.entries(cast).map(([id,profile])=>{
    const avatar=encode(fs.readFileSync(path.join(art,id,'avatar.png')));
    const clips=actions.map(([label,suffix,shot,extra])=>{
      const name='voice-'+id+suffix;
      const mixed=render(effects,.51,A=>stroke(A,.132,id,shot,extra));
      assert.ok(mixed.peak<.92 && mixed.played.some(e=>e.name===name),name);
      return {label,solo:encode(fs.readFileSync(effects[name].file)),court:encode(wav(mixed.samples))};
    });
    return {name:characters[id].name,avatar,clips,note:profile.note};
  });
  const template=fs.readFileSync(path.join(__dirname,'effort-review.html'),'utf8');
  fs.writeFileSync(path.join(output,'effort.html'),template.replace('/*CAST*/[]',JSON.stringify(players))
    .replace('RALLY_WAV',encode(wav(match.samples))));
};
