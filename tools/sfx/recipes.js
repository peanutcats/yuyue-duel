'use strict';
// Archived earshot recipes. Keep the original racket recipes for archive
// reproducibility. Live contacts come from prepare_court.py instead.
const skills = require('../../minigame/src/skill-materials');

// String pitch, decay in ms, cork snap (s), head weight, brightness and string gain.
const rackets = {
  hit:     [1190, 21, .016, 122,  8300, .58],
  perfect: [1340, 30, .014, 132, 10300, .82],
  power:   [1130, 25, .023,  96, 12000, .60],
  touch:   [1260, 13, .011, 144,  5700, .43],
  kill:    [1440, 16, .012, 115, 11800, .47],
  mishit:  [ 670,  9, .024, 102,  3300, .23],
  drive:   [1290, 14, .012, 125,  9700, .50],
  brush:   [1075,  9, .010, 142,  6800, .24],
};

// Source, lower and upper cutoffs, segment length, offset. Keep the onset
// and shorten the release for fast multi-beat casts.
const materials = {
  air:['whoosh/fast',260,6100,.18], surf:['splash/plunge',160,6500,.32],
  undertow:['waves/rocks',110,2500,.4,.52], drop:['water/drop',740,7300,.16],
  glass:['glass/tap',920,9500,.18], ice:['ice/crack',1770,11500,.19],
  mirror:['glass/clink',860,7200,.16], silk:['whoosh/cloth',420,4600,.2],
  wire:['note/steel_guitar',480,7900,.14], pan:['pot/clang',240,4800,.18],
  steam:['pan/sizzle',1250,6900,.18,.22], star:['mallet/celesta',670,8800,.19],
  bell:['bell/desk',780,6200,.17], gear:['ratchet/wrench',490,6400,.15,.11],
  metal:['tick/metal',470,8800,.15], sole:['step/tile',120,3500,.14],
  vine:['step/twigs',360,5400,.19], wood:['knock/wood',210,5700,.14],
  quill:['flick/thin',680,8800,.15], data:['switch/electronic',850,6500,.12],
  relay:['switch/panel',450,5600,.12], static:['glitch/short',1270,7300,.13],
  key:['keyboard/mechanical',680,6800,.11], coin:['coin/drop',1240,9700,.17],
  paper:['paper/card',850,7200,.19], fold:['paper/crumple',1250,8200,.17],
  stone:['step/pebbles',110,4100,.2], bone:['knock/hollow',260,3400,.14],
  stamp:['stamp/press',120,3700,.16], shutter:['camera/shutter',570,7000,.15],
  film:['zipper/pull',380,4400,.18], ink:['splash/small',180,2700,.16],
  brush:['swipe/paper',750,6200,.18], leather:['leather/grab',160,3200,.18],
  chalk:['pencil/write',1480,7600,.16,.13], clapper:['book/shut',320,4800,.16],
  seed:['step/leaves',830,6800,.18], pencil:['pencil/write',1200,7100,.17,.39],
};
const gestures = {
  dash:[0,.24], rise:[0,.34], turn:[0,.19,.50], return:[0,.32,.58],
  spread:[0,.16,.37], split:[0,.21,.30], orbit:[0,.16,.37,.55],
  stamp:[0,.27], pulse:[0,.39],
};
const families = {
  skill:'wood', 'skill-power':'stamp', 'skill-flow':'surf', 'skill-time':'gear',
  'skill-wind':'air', 'skill-mirage':'mirror', 'skill-ice':'ice', 'skill-prism':'glass',
  'skill-silk':'silk', 'skill-ink':'ink', 'skill-mechanical':'gear',
  'office-return':'stamp','paper-fold':'fold','paper-glide':'paper',
  'story-steps':'sole',
  'story-keyboard':'key','story-enter':'silk','story-intent':'bell',
  'story-prediction':'star','emote-bonk':'wood',
  'emote-sparkle':'star','emote-slip':'sole','cue-heal':'drop','cue-charge':'wire',
  'cue-weaken':'stone','cue-drain':'undertow','cue-slow':'ice','cue-leaf':'quill',
  'cue-crit':'clapper','cue-synergy':'star','cue-gold':'coin','cue-cast':'relay',
  'cue-rival':'pan','cue-guard':'metal',
};
const scene = {
  'story-goose':['geese/honk',.03], 'story-river':['stream/brook',.32],
  'story-rain':['rain/wood',.15], 'story-bus':['city/street',.34],
  'story-paper':['paper/page',0], 'story-switch':['switch/wall',0],
  'story-door':['door/shut',.03], 'story-snap':['whip/crack',.06],
  'story-clamp':['ratchet/wrench',.08], 'story-bun':['pot/boil',.2],
  'emote-sip':['drink/pour',.06], 'emote-pop':['receive/cork',0],
  'field-shore':['waves/sand',.38], 'field-wind':['wind/open',.2],
  tired:['breath/pant',.09], whistle:['whistle/referee',.041],
};
const notes = {
  ready:['mallet/pluck',7],success:['mallet/marimba',5],blip:['tick/wood',5],
  point:['mallet/marimba',2],'point-lost':['mallet/marimba',-5],
  win:['mallet/up4',2],lose:['note/pizzicato',-4],recover:['pluck/kalimba',2],
  reject:['knock/table',-3],
};
// Alternate takes and damped releases chosen after checking earshot's
// click, tail and comb-ring audits. These settings apply to individual cues.
const retakes = {
  'step-snow':1,cheer:1,'story-switch':1,'cast-chaolai':1,'cast-huoquan':1,'cast-kuorong':1,
  'accent-chuanmen':1,'accent-dangteng':1,'accent-fuzhi':2,'accent-hongxian':1,'accent-huoquan':1,
  'accent-jieli':2,'accent-jiewang':1,'accent-lingxin':1,'accent-meida':1,'accent-pingyi':1,
  'accent-shuizhong':1,'accent-yati':1,
};
const damped = {
  'bell/desk':{sound:'mallet/glock',cut:[0,.13],fade_out:.078},
  'glass/clink':{sound:'glass/tap',fade_out:.092},
  'note/steel_guitar':{sound:'note/muted_guitar',fade_out:.095},
  'glitch/short':{sound:'zipper/pull',fade_out:.085},
  'switch/electronic':{sound:'switch/small',cut:[0,.12],fade_out:.078},
  'step/powder':{sound:'step/snow',cut:[0,.135],fade_out:.07},
  'switch/wall':{sound:'switch/small',cut:[0,.075],fade_out:.047},
  'water/drop':{sound:'drip/drop',fade_out:.072},
  'switch/panel':{sound:'switch/industrial',fade_out:.067},
};
function recipe(name,clip,seed) {
  const kind=name.replace(/-\d+$/,''), dur=+clip.duration.toFixed(4), layers=[];
  const sec=n=>+n.toFixed(5);
  const take=(sound,gain=0,opts={})=>layers.push({sound,gain,...opts});
  function mark(material,at,tuning,gain) {
    const [source,lo,hi,span,start=0]=materials[material];
    const pitch=+(12*Math.log2(tuning)).toFixed(2);
    take(source,gain,{at:sec(at),pitch,cut:[start,sec(start+span)],highpass:lo,lowpass:hi,
      fade_out:sec(span*.34),seed:layers.length});
  }
  const spec = skills[name.replace(/^(cast|accent)-/,'')];
  if (rackets[kind]) {
    // Racket/hit has ~69 ms of swing before the cork. Cut *after* pitch
    // conversion to keep the attack in sync with the separately played swing.
    const [, , snap, body, top] = rackets[kind];
    const pitch=({hit:0,perfect:1.5,power:-1.8,kill:2.4,mishit:-4,touch:2.2,drive:1.2,brush:2.7})[kind]
      + (name.endsWith('-2')?.48:name.endsWith('-3')?-.52:0);
    const start=sec(.066/2**(pitch/12));
    take('racket/hit',0,{pitch,cut:[start,sec(start+dur)],highpass:110,lowpass:top,fade_out:sec(dur*.42)});
    layers.push({source:'noise',color:'white',highpass:1400,lowpass:top,dur:.024,fade_in:.0003,
      fade_out:.023,gain:kind==='brush'?-10:-6});
    layers.push({source:'sine',hz:body,dur:sec(snap*3),fade_in:.001,fade_out:sec(snap*2.9),gain:kind==='power'?-7:-14});
    if (kind==='brush')take('flick/thin',-6,{pitch:4,highpass:1650});
    if (kind==='power')take('whoosh/fast',-10,{pitch:-2,at:.002,lowpass:5200});
    if (kind==='mishit')take('knock/hollow',-1,{pitch:5,lowpass:2600});
  } else if (spec) {
    const accent=name.startsWith('accent-');
    const beats=accent?[0]:gestures[spec.gesture];
    beats.forEach((t,i)=>mark(accent||i?spec.accent:spec.material,t*dur,
      spec.tuning*(i%2?1.14:.95),i?-3:0));
    if (!accent) {
      const motion=({dash:'whoosh/fast',rise:'flick/thin',turn:'whoosh/rope',return:'swipe/cloth',
        spread:'whoosh/airy',split:'swish/stick',orbit:'whoosh/spin',stamp:'thump/soft',pulse:'tick/wood'})[spec.gesture];
      take(motion,-7,{pitch:spec.passive?4:-1,highpass:140});
    }
  } else if (scene[name]) {
    const [source,offset]=scene[name];
    take(source,0,{cut:[offset,sec(offset+dur)],highpass:90,fade_in:sec(Math.min(.025,dur*.035)),
      fade_out:sec(dur*.24)});
    if(name==='story-bus')take('train/pass',-7,{lowpass:530,cut:[1,1.75]});
    if(name==='story-rain')take('rain/window',-7,{highpass:1900,cut:[.41,1.26]});
  } else if (families[name]) {
    const material=families[name];
    const beats=({'story-steps':[0,.19,.37],'story-keyboard':[0,.043,.114,.157,.25],
      'skill-mechanical':[0,.046,.079,.107]})[name] || [0];
    beats.forEach((t,i)=>mark(material,t,1+i*.055,i%2?-3:0));
    if(dur>.2 && beats.length===1)take(name.startsWith('cue-')?'mallet/pluck':'whoosh/soft',-10,{pitch:seed%9-4});
  } else if (['applause','cheer','cheer-big'].includes(name)) {
    const big=name==='cheer-big';
    if(name!=='applause')take('crowd/cheer',0,{seed:big?0:1,cut:big?[.28,1.92]:[.11,.83],
      highpass:155,lowpass:7800,fade_in:big?.16:.098,fade_out:big?.5:.27});
    if(name!=='cheer')take('applause/audience',big?-3:0,{cut:[.42,sec(.42+dur)],
      highpass:220,fade_in:.08,fade_out:big?.48:.29});
    take('clap/hands',name==='applause'?-3:-8,{at:.054,scatter:{rate:big?38:21,rate_to:9,
      dur:sec(dur-.13),pitch:3,gain:8},fade_out:.23});
  } else if (kind.startsWith('swing') || name==='whiff' || name==='replay-in') {
    const heavy=kind==='swing-power';
    take(name==='whiff'?'flick/thin':name==='replay-in'?'swipe/paper':'whoosh/fast',0,
      {pitch:heavy?-4:name.endsWith('-2')?4:1,lowpass:heavy?6900:9600});
    if(heavy)take('whoosh/stick',-4,{highpass:310,at:.008});
  } else if (kind.startsWith('step') || ['jump','land','skid'].includes(kind)) {
    const source=({'step-wood':'step/floorboard','step-deck':'step/wood','step-snow':'step/powder',
      jump:'step/tile',land:'step/concrete',skid:'swipe/hand'})[kind] || 'step/tile';
    take(source,0,{pitch:kind==='land'?-3:kind==='jump'?4:1,highpass:90});
    if(kind==='jump')take('whoosh/cloth',-6,{pitch:5});
    if(kind==='skid')take('leather/grab',-5,{pitch:6,highpass:470});
  } else if (['floor','net','net-tape'].includes(kind)) {
    take(kind==='floor'?'knock/soft':kind==='net'?'cloth/flag':'cloth/rustle',0,{pitch:5,lowpass:5400});
    if(kind==='floor')take('tap/fingertip',-9,{at:.054,pitch:5});
    else take('tick/wood',kind==='net'?-10:-3,{pitch:3});
  } else {
    const [id,pitch]=notes[name];
    take(id,0,{pitch,lowpass:6100});
  }
  if(retakes[name]) for(const layer of layers) Object.assign(layer,damped[layer.sound]);
  return {name,seed:seed%1000000+(retakes[name]||0),recipe:{name:name.replaceAll('-','_'),says:name.replaceAll('-',' '),
    space:'dry',kind:'event',dur,layers}};
}
module.exports={recipe,rackets};
