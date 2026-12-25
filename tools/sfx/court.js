'use strict';
const { RATE, sound, finish } = require('../sound-design');
function mix(dest, source, gain, offset=0) {
  let peak = 0;
  for (const x of source) peak = Math.max(peak,Math.abs(x));
  if (!peak) return;
  const scale=gain/peak;
  for(let i=0;i<source.length && i+offset<dest.length;i++) dest[i+offset]+=source[i]*scale;
}

// Playback gain, then a peak for each take. Matched by K-weighted energy
// over 200 ms: a resonant string needs less peak than a short, dry crack.
const contactLevels={
  hit:     [.96, .83, .84, .82],
  perfect: [.98, .72, .85, .79],
  power:   [1,   .78, .88, .77],
  kill:    [1,   .86, .79],
  drive:   [.98, .80, .83],
  touch:   [.92, .39, .58],
  mishit:  [.88, .55, .48],
  brush:   [.96, .66, .40],
};
// Peak, gain and earshot layer for motion, cloth and floor only.
const levels={
  swing:[.37,.41,.16], 'swing-power':[.47,.44,.15], whiff:[.36,.40,.14],
  step:[.41,.46,.22], 'step-wood':[.41,.46,.47],
  'step-deck':[.42,.46,.54], 'step-snow':[.39,.46,.97],
  jump:[.43,.46,.32], land:[.50,.49,.34], skid:[.45,.46,.18],
  floor:[.42,.56,.64], net:[.36,.57,1.45], 'net-tape':[.40,.63,.81],
};
function physical(name,clip,take,recording) {
  const kind=name.replace(/-\d+$/,'');
  const x=new Float64Array(recording.length);
  if (clip.group==='impact') {
    // One recorded strike per cue. Do not add a second transient or run
    // the per-sample saturator over the attack and the string overtones.
    const variant=name===kind?1:Number(name.slice(kind.length+1));
    const gain=contactLevels[kind][0], peak=contactLevels[kind][variant];
    if(!(peak>0 && peak<.9))throw Error('Missing or invalid contact level: '+name);
    mix(x,recording,peak);
    return {...clip,samples:Float32Array.from(x),peak,gain,duration:x.length/RATE};
  }
  const [peak,gain,support]=levels[kind];
  mix(x,take,support);
  mix(x,recording,1);
  const samples=finish(x,peak);
  return {...clip,samples,peak,gain,duration:samples.length/RATE};
}

// Short D-major/pentatonic figures leave the longer melody to the score.
const notes={
  point:[.052,.058,587,880,1175], 'point-lost':[.05,.069,493.88,370],
  ready:[0,.073,880,1175], success:[0,.06,740,988,1175],
  win:[.018,.104,440,587,740,880,1175], lose:[0,.109,587,493.88,370,293.66],
  recover:[0,.07,440,660], blip:[0,0,990], 'replay-in':[.024,.053,587,880,1320],
  reject:[0,.052,370,262],
};
function figure(s,name,span) {
  const [start,gap,...pitches]=notes[name];
  pitches.forEach((f,i)=>{
    const at=start+i*gap, tail=Math.min((span-at)*.25,gap*1.1||.009);
    s.modal(at,.42,tail,f,[1,2.005,3.98,5.53],.004);
    s.richTone(at,.12,tail*.8,f*.51,f*.5,{h2:.16,glide:.004});
    s.burst(at,.19,.002,1230,6300);
  });
  if(name==='replay-in')s.whoosh(0,span*.9,.55,340,4580,3);
}

// Layer the game's tuned resonators behind the rendered earshot take.
// The crowd, natural backgrounds and whistle are entirely earshot.
function design(entry,clip,take) {
  const {name,seed}=entry, {duration:dur,group,peak}=clip;
  const s=sound(dur,seed);
  let support=.33, reflections=.18;
  if(group==='ambience'||['tired','whistle','story-rain','story-river','story-goose','story-door','story-paper','story-bus'].includes(name)) {
    support=0;
    reflections=0;
  } else if(notes[name]) {
    figure(s,name,dur);
    support=.8;
  } else {
    const skill=name.startsWith('cast-') || name.startsWith('accent-');
    support=skill?.54:name.startsWith('story-')?.28:.45;
    s.x.set(clip.samples.subarray(0,s.x.length));
  }
  const x=new Float64Array(s.x.length);
  if(support) mix(x,s.x,support);
  // Give the shuttle landing a short head start over the crowd and scoring cues.
  const delay=['cheer','cheer-big','applause'].includes(name)?.07:
    name==='point'||name==='point-lost'?.046:0;
  mix(x,take,1,Math.round(delay*RATE));
  if (reflections) {
    s.x.set(x);
    s.reflections(reflections);
    return finish(s.x,peak);
  }
  return finish(x,peak);
}
module.exports={design,physical};
