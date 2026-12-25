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
  air(v){ v.wash(0,.96,240,2600,1.35,2.4);v.wash(.26,.64,2900,680,.62,2.1);v.note(.04,420,920,.14,.28); },
  surf(v){ v.wash(0,.97,140,1100,1.65,1.9);v.wash(.22,.66,950,4800,.92,2.4);v.grains(.34,10,2900,.32);v.punch(0,.22,120,64); },
  undertow(v){ v.wash(0,.98,3800,190,1.55,2.3);v.punch(.06,.28,170,74);v.note(.32,330,132,.18,.44); },
  drop(v){ v.note(0,980,520,.52,.26,.018);v.note(.20,1480,920,.34,.28,.015);v.modal(1680,[1,2.04],.18,.24);v.noise(.04,1200,4800,.24,.09); },
  glass(v){ v.modal(1340,[1,2.67,4.12,5.35],.62,0,.005);v.noise(0,2000,9000,.42,.024);v.wash(.04,.50,1800,6200,.24,3.0); },
  ice(v){ v.grains(0,8,3800,.82);v.modal(1780,[1,1.57,2.98,4.22],.48,.04,.006);v.wash(.02,.52,4800,1900,.34,2.8); },
  mirror(v){ v.wash(0,.62,520,3400,.42,3.0);v.modal(1120,[1,1.014,2.51,3.92],.52,.10,.008); },
  silk(v){ v.wash(0,.92,2600,920,.88,2.6);v.wash(.14,.68,900,3900,.42,2.4);v.note(.18,640,980,.18,.34,.045); },
  wire(v){ v.note(0,640,268,.46,.38,.025);v.modal(880,[1,2.04,3.12,4.45],.38,.02,.004);v.noise(0,1800,6800,.24,.025); },
  pan(v){ v.punch(0,.40,220,96);v.noise(0,720,6400,.82,.042);v.modal(425,[1,2.31,3.74,5.25],.68,0,.004); },
  steam(v){ v.wash(0,.97,720,4600,1.15,2.2);v.grains(.24,6,1120,.20);v.punch(0,.16,180,92); },
  star(v){ v.modal(920,[1,1.5,2,3.01,4.02],.48,0,.006);v.modal(1840,[1,2.01],.26,.28,.007);v.wash(.04,.55,2200,7200,.22,3.2); },
  bell(v){ v.modal(1140,[1,2.39,3.17,4.76],.58,0,.005);v.noise(0,2200,8200,.20,.018); },
  gear(v){ for(const [k,t] of [0,.14,.28,.42,.56].entries()){v.noise(t,1400+k*200,6200,.48,.034);v.modal(840+k*90,[1,2.16],.24,t,.003);}v.wash(.08,.55,1100,4400,.26,2.3); },
  metal(v){ v.punch(0,.26,240,115);v.modal(670,[1,2.12,3.82,5.15],.60,0,.004);v.wash(.08,.64,1500,4600,.52,2.6); },
  sole(v){ v.punch(0,.34,185,78);v.noise(0,220,1850,.88,.09);v.wash(.10,.54,780,3400,.82,2.4); },
  vine(v){ v.wash(0,.56,640,3100,.72,2.4);v.note(.26,560,210,.44,.36,.03);v.grains(.32,6,1840,.30); },
  wood(v){ v.punch(0,.32,260,118);v.modal(640,[1,1.76,2.85],.52,0,.002);v.noise(0,480,3200,.62,.055); },
  quill(v){ v.wash(0,.68,420,2800,1.22,2.5);v.grains(.20,7,3200,.34);v.note(.14,980,1420,.14,.24); },
  data(v){ v.modal(960,[1,2.0],.30,0,.002);v.modal(1440,[1,2.0],.26,.16,.002);v.modal(1200,[1,1.5],.22,.36,.002);v.noise(0,2400,7800,.18,.018); },
  relay(v){ v.noise(0,780,5800,.54,.045);v.note(.12,460,820,.34,.32,.025);v.modal(1160,[1,2.01],.22,.34,.003); },
  static(v){ v.grains(0,12,2900,.78);v.note(.18,680,280,.28,.24,.025);v.wash(.04,.55,1600,5200,.26,2.2); },
  key(v){ v.noise(0,780,4400,.82,.042);v.modal(1220,[1,2.24],.30,0,.002);v.noise(.26,480,2400,.46,.048); },
  coin(v){ v.modal(1540,[1,1.92,3.08,4.62],.62,0,.005);v.modal(2310,[1,1.98],.26,.22,.005);v.noise(0,2600,9200,.22,.016); },
  paper(v){ v.wash(0,.78,760,4200,.82,2.3);v.grains(.07,8,2600,.46); },
  fold(v){ v.wash(0,.44,1580,5600,.86,2.5);v.noise(.32,1600,8200,.84,.050);v.wash(.46,.42,2900,980,.52,2.2); },
  stone(v){ v.punch(0,.52,180,62);v.noise(0,180,2200,.94,.14);v.grains(.20,7,1380,.46); },
  bone(v){ v.punch(0,.28,230,104);v.modal(610,[1,1.79,3.12,4.35],.44,0,.003);v.noise(0,520,4600,.76,.068); },
  stamp(v){ v.punch(0,.56,210,70);v.noise(0,150,1650,.96,.11);v.noise(.10,1450,3600,.36,.075); },
  shutter(v){ for(const [k,t] of [0,.16,.40].entries()){v.noise(t,780+k*240,5600,.84,.042);v.modal(1360+k*120,[1,2.15],.24,t,.002);} },
  film(v){ v.grains(0,10,1360,.70);v.wash(.08,.74,780,310,.50,2.1);v.note(.05,360,310,.14,.32); },
  ink(v){ v.punch(0,.30,195,84);v.note(0,590,248,.38,.26,.024);v.wash(.07,.74,420,2500,.78,2.2);v.noise(.34,620,2900,.42,.068); },
  brush(v){ v.wash(0,.92,980,4400,.94,2.4);v.grains(.15,6,2100,.28);v.note(.06,520,880,.14,.26); },
  leather(v){ v.punch(0,.54,235,88);v.modal(530,[1,1.62],.26,0,.002);v.noise(0,520,4200,.58,.065); },
  chalk(v){ v.wash(0,.74,2100,5200,.86,2.7);v.note(.10,2750,2150,.14,.22);v.grains(.24,6,3600,.34); },
  clapper(v){ v.punch(0,.36,280,120);v.noise(0,680,5800,.94,.052);v.modal(760,[1,1.65,2.74],.42,0,.003);v.noise(.24,720,4200,.72,.058); },
  seed(v){ v.grains(0,8,1480,.72);v.note(.26,720,1220,.24,.26,.032);v.modal(1380,[1,1.98],.18,.34,.004); },
  pencil(v){ v.wash(0,.44,1480,4000,.84,2.6);v.wash(.44,.48,3200,1150,.78,2.4);v.grains(.11,5,2600,.26); }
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
        note(t,f,end,amp,decay,glide=.024){s.richTone(start+t*span,amp*gain,span*decay,f*pitch,end*pitch,{glide,h2:.22,h3:.07,shimmer:.003});},
        noise(t,lo,hi,amp,decay){s.burst(start+t*span,amp*gain,span*decay,lo*pitch,hi*pitch);},
        wash(t,len,lo,hi,amp,q=2.2){s.whoosh(start+t*span,len*span,amp*gain,lo*pitch,hi*pitch,q);},
        ring(f,ratios,amp,t=0){s.modal(start+t*span,amp*gain,span*.36,f*pitch,ratios,.004);},
        modal(f,ratios,amp,t=0,shimmer=.004){s.modal(start+t*span,amp*gain,span*.38,f*pitch,ratios,shimmer);},
        punch(t,amp,startF=210,endF=72){s.punch(start+t*span,amp*gain,Math.min(.09,span*.42),startF*Math.min(1.25,pitch),endF*Math.min(1.2,pitch));},
        grains(t,n,f,amp){for(let i=0;i<n;i++){const u=(i+.21*Math.sin(i*8.3))/(n+1);this.noise(t+u*(.91-t),f*(.38+.2*u),f*(1.6+u),amp*(1-.56*u),.028+.016*(i%3));}}
      };
    }
    // Crisp onset sheen on active casts so every cast immediately reads through court music/rallies.
    if(!short&&!passive){
      const baseF=520*tuning;
      if(gesture==='dash'||gesture==='split')s.whoosh(0,duration*.36,.24,460*tuning,3200*tuning,2.4);
      else if(gesture==='rise')s.richTone(0,.14,duration*.38,baseF*.85,baseF*1.65,{glide:.055,h2:.18});
      else if(gesture==='stamp')s.punch(0,.26,.065,205*tuning,74);
      else if(gesture==='orbit'||gesture==='turn')s.modal(.01,.16,duration*.45,baseF*1.5,[1,1.5,2.01],.006);
      else s.whoosh(0,duration*.32,.18,600*tuning,2400*tuning,2.1);
    }
    const beats=short?[[0,.94,1.08,1]]:rhythms[gesture];
    beats.forEach(([at,length,pitch,gain],i)=>{
      const part=short?accent:i===0?material:accent;
      materials[part](voice(at*duration,length*duration,tuning*pitch,gain));
    });
    s.reflections(ocean?.19:.15);
    add(name,finish(s.x,short?.40:passive?.44:.62),'skill',short||passive?2:4,short?.52:passive?.56:.70,short?.23:.10);
    effects[name].root=spec.root;
  }
  for(const [id,spec] of Object.entries(skills)){
    make(id,spec,false);
    if(!spec.passive)make(id,spec,true);
  }
  for(const [name,shore] of [['field-wind',false],['field-shore',true]]){
    const s=sound(shore?1.14:.96,seedOf(name));
    s.whoosh(0,shore?1.06:.86,shore?1.45:1.05,shore?140:250,shore?920:1480,2.2);
    s.whoosh(.20,shore?.90:.68,.72,shore?1800:2600,shore?3800:640,2.5);
    if(shore)for(let i=0;i<9;i++)s.burst(.42+i*.062,.14,.014,880+i*185,4800);
    s.reflections(.22);
    add(name,finish(s.x,.34),'ambience',0,.45,1.4);
    effects[name].root=skills.fengkou.root;
  }
};
