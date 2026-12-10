'use strict';
const skills = require('../minigame/src/skill-materials');

// Original Foley rendered offline. Times in the instruments are fractions of
// one gesture, so a trigger retains its material with a much shorter envelope.
const rhythms = {
  dash:   [[0,.69,.84,.78],[.31,.56,1.14,1]],
  rise:   [[0,.42,.72,.66],[.20,.74,1.20,1]],
  turn:   [[0,.48,1.13,.82],[.23,.44,.73,.70],[.46,.48,1.12,1]],
  return: [[0,.50,1.18,.75],[.29,.31,.84,.60],[.49,.48,.73,1]],
  spread: [[0,.61,.84,.90],[.29,.46,1,.72],[.46,.48,1.24,.72]],
  split:  [[0,.39,1,.95],[.26,.40,.80,.78],[.45,.44,1.27,.80]],
  orbit:  [[0,.37,.84,.72],[.19,.33,1.12,.9],[.39,.34,1.24,.76],[.58,.34,.91,.65]],
  stamp:  [[0,.44,.88,.55],[.30,.64,1.03,1]],
  pulse:  [[0,.60,1,.85],[.39,.51,1.16,.65]]
};

// Different resonators, friction bands and attacks distinguish e.g. a glass
// face, a coin, and a ratchet even on the midrange of a phone speaker.
const materials = {
  air(v){ v.wash(0,.98,210,1800,1.3);v.wash(.29,.60,2350,670,.50); },
  surf(v){ v.wash(0,.97,130,720,1.8);v.wash(.26,.62,1100,4100,.82);v.grains(.40,8,2600,.27); },
  undertow(v){ v.wash(0,.98,3500,200,1.6);v.note(.37,310,138,.09,.42); },
  drop(v){ v.note(0,1030,510,.50,.28);v.note(.24,1420,890,.28,.30);v.noise(.05,1000,4100,.25,.11); },
  glass(v){ v.ring(1300,[1,2.67,4.12],.57);v.noise(0,1500,7800,.38,.034); },
  ice(v){ v.grains(0,6,3300,.85);v.ring(1740,[1,1.57,2.98],.40); },
  mirror(v){ v.wash(0,.61,470,2640,.34);v.ring(1080,[1,1.015,2.51],.44,.16); },
  silk(v){ v.wash(0,.93,2250,890,.80);v.note(.21,620,790,.11,.31); },
  wire(v){ v.note(0,600,264,.46,.38);v.ring(855,[1,2.05,3.12],.31); },
  pan(v){ v.noise(0,650,5900,.88,.055);v.ring(410,[1,2.31,3.74,5.25],.64); },
  steam(v){ v.wash(0,.97,640,3840,1.1);v.grains(.29,4,760,.13); },
  star(v){ v.ring(905,[1,1.5,2,3.01],.43);v.note(.36,1840,1840,.13,.43); },
  bell(v){ v.ring(1120,[1,2.39,3.17],.53); },
  gear(v){ for(const t of [0,.14,.29,.43,.58]){v.noise(t,1200,5400,.48,.046);v.note(t,880,636,.22,.07);} },
  metal(v){ v.ring(650,[1,2.1,3.8],.57);v.wash(.11,.63,1400,3500,.48); },
  sole(v){ v.noise(0,160,1410,.92,.12);v.wash(.13,.51,680,2800,.75); },
  vine(v){ v.wash(0,.53,650,2510,.65);v.note(.31,530,215,.43,.35);v.grains(.37,4,1640,.27); },
  wood(v){ v.note(0,620,382,.48,.15);v.note(0,1080,990,.29,.095);v.noise(0,390,2670,.65,.07); },
  quill(v){ v.wash(0,.65,350,1840,1.2);v.grains(.24,6,2930,.32); },
  data(v){ v.note(0,950,950,.29,.13);v.note(.17,1430,1430,.24,.12);v.note(.39,1180,1180,.19,.10); },
  relay(v){ v.noise(0,660,5220,.54,.06);v.note(.15,450,755,.31,.33);v.note(.39,1130,1130,.13,.12); },
  static(v){ v.grains(0,10,2560,.78);v.note(.21,640,287,.27,.23); },
  key(v){ v.noise(0,650,3420,.83,.055);v.note(0,1180,687,.25,.12);v.noise(.29,390,1800,.42,.06); },
  coin(v){ v.ring(1520,[1,1.92,3.08],.60);v.note(.24,2270,1980,.16,.15); },
  paper(v){ v.wash(0,.75,680,3430,.77);v.grains(.09,7,2340,.47); },
  fold(v){ v.wash(0,.45,1480,4950,.85);v.noise(.35,1380,7700,.85,.065);v.wash(.48,.42,2500,910,.48); },
  stone(v){ v.noise(0,160,1940,1,.17);v.note(0,275,155,.36,.25);v.grains(.23,6,1250,.46); },
  bone(v){ v.ring(590,[1,1.79,3.12],.37);v.noise(0,430,4000,.79,.092); },
  stamp(v){ v.noise(0,120,1310,1,.14);v.note(0,308,135,.62,.29);v.noise(.12,1250,2930,.32,.09); },
  shutter(v){ for(const t of [0,.17,.42]){v.noise(t,650,4820,.88,.055);v.note(t,1330,680,.20,.068);} },
  film(v){ v.grains(0,9,1180,.72);v.wash(.10,.70,630,280,.44); },
  ink(v){ v.note(0,580,245,.37,.24);v.wash(.09,.70,390,1930,.72);v.noise(.38,560,2410,.45,.08); },
  brush(v){ v.wash(0,.91,930,3740,.90);v.grains(.18,5,1820,.24); },
  leather(v){ v.note(0,245,109,.80,.32);v.note(0,515,374,.23,.14);v.noise(0,460,3600,.57,.085); },
  chalk(v){ v.wash(0,.72,1900,4360,.89);v.note(.12,2700,2100,.10,.21);v.grains(.29,5,3300,.32); },
  clapper(v){ v.noise(0,520,4800,.95,.07);v.ring(740,[1,1.65],.35);v.noise(.26,650,3630,.75,.075); },
  seed(v){ v.grains(0,7,1290,.73);v.note(.31,705,1110,.17,.22); },
  pencil(v){ v.wash(0,.44,1320,3340,.85);v.wash(.46,.48,2840,1050,.76);v.grains(.13,4,2370,.21); }
};

module.exports=function buildSkillFoley({sound,finish,seedOf,add,effects}){
  function make(id,spec,short){
    const {material,accent,gesture,tuning,passive}=spec;
    const name=(short?'accent-':'cast-')+id;
    const ocean=material==='surf'||material==='undertow';
    const duration=short ? (ocean?.31:.195) : passive?.235 : ocean?.83 : id==='fengkou'?.74 : .39;
    const s=sound(duration,seedOf(name));
    function voice(start,span,pitch,gain) {
      return {
        note(t,f,end,amp,decay){s.tone(start+t*span,amp*gain,span*decay,f*pitch,end*pitch);},
        noise(t,lo,hi,amp,decay){s.burst(start+t*span,amp*gain,span*decay,lo*pitch,hi*pitch);},
        wash(t,len,lo,hi,amp){s.sweep(start+t*span,len*span,amp*gain,lo*pitch,hi*pitch);},
        ring(f,ratios,amp,t=0){ratios.forEach((r,i)=>this.note(t,f*r,f*r,amp/(1+i*1.7),.32/(1+i*.4)));},
        grains(t,n,f,amp){for(let i=0;i<n;i++){const u=(i+.21*Math.sin(i*8.3))/(n+1);this.noise(t+u*(.91-t),f*(.35+.2*u),f*(1.5+u),amp*(1-.58*u),.033+.018*(i%3));}}
      };
    }
    const beats=short?[[0,.94,1.08,1]]:rhythms[gesture];
    beats.forEach(([at,length,pitch,gain],i)=>{
      const part=short?accent:i===0?material:accent;
      materials[part](voice(at*duration,length*duration,tuning*pitch,gain));
    });
    s.reflections(ocean?.13:.09);
    add(name,finish(s.x,short?.36:passive?.40:.58),'skill',short||passive?2:4,short?.48:passive?.53:.67,short?.23:.10);
    effects[name].root=spec.root;
  }
  for(const [id,spec] of Object.entries(skills)){
    make(id,spec,false);
    if(!spec.passive)make(id,spec,true);
  }
  for(const [name,shore] of [['field-wind',false],['field-shore',true]]){
    const s=sound(shore?1.14:.96,seedOf(name));
    s.sweep(0,shore?1.05:.84,shore?1.5:1,shore?130:230,shore?820:1250);
    s.sweep(.22,shore?.90:.68,.70,shore?1700:2400,shore?3500:610);
    if(shore)for(let i=0;i<7;i++)s.burst(.48+i*.064,.12,.012,800+i*170,4200);
    add(name,finish(s.x,.32),'ambience',0,.43,1.4);
    effects[name].root=skills.fengkou.root;
  }
};
