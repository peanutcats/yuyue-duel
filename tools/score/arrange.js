'use strict';
const charts=require('./charts');
const {TRACKS}=require('../../js/soundtrack');
const scales={
  major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],
  mixolydian:[0,2,4,5,7,9,10],lydian:[0,2,4,6,7,9,11],
};
const chordTypes={
  '':[0,4,7],M:[0,4,7,11],m:[0,3,7,10],s:[0,5,7],a:[0,4,7,14],
  '6':[0,4,7,9],'7':[0,4,7,10],D:[0,4,7,10],h:[0,3,6,10],
};
const parts={i:['intro',0],a:['theme',0],b:['answer',4],c:['contrast',8],d:['development',12],
  x:['break',12],r:['return',0],z:['turnaround',4]};
const drumGain={
  kick:.28,soft:.185,deep:.25,club:.18,snare:.18,fat:.145,brush:.09,snap:.125,rim:.082,stick:.09,
  hat:.045,open:.041,pedal:.055,tick:.045,ride:.053,shaker:.052,tamb:.048,clap:.112,
  clave:.06,conga:.092,bongo:.076,cajon:.16,tom:.15,high:.125,frame:.19,crash:.075,
};
const around=(n,lo)=>lo+((n-lo)%12+12)%12;
function arrangement(id) {
  const tr=TRACKS[id],chart=charts[id];
  if(!tr||!chart)throw Error('Missing score '+id);
  const {key,mode,beats,bars}=tr;
  const {form,band,swing}=chart;
  const [lead,answer,comp,bass]=band, melody=chart.tune.split(' '), chords=chart.harmony.split(' ');
  const scale=scales[mode], events=[], sections=[];
  const degree=d=>key+scale[(d%7+7)%7]+Math.floor(d/7)*12;
  const quiet=['pause','story-night','aurora','defeat','map'].includes(id);
  const driving=['clutch','rally','prep','arena','neon','trial'].includes(id);
  const feel=id==='pause'?.045:quiet?.024:driving?.005:.011;
  const rhythm=chart.drums;
  for(let bar=0;bar<bars;bar++){
    const part=form[Math.floor(bar/4)],phrase=bar%4,[label,first]=parts[part];
    const cell=first+phrase,symbol=chords[cell];
    const intro=part==='i',solo=part==='x',variation=part==='r'||part==='z',other=part==='c'||part==='d';
    const strength=intro?.74:solo?.68:variation?1.05:other?.91:.96;
    if(!phrase)sections.push({name:label,bar});
    const root=degree(Number(symbol[0])-1);
    const intervals=chordTypes[symbol.slice(1)];
    const harmony=intervals.map(n=>around(root+n,52)).sort((a,b)=>a-b);
    // Spread out closely spaced neighbouring notes in lower registers.
    if(harmony[1]-harmony[0]<3)harmony.push(harmony.shift()+12);
    const tone=i=>harmony[i%harmony.length]+12*Math.floor(i/harmony.length);
    const sub=around(root,32);
    const chordTone=i=>[sub,sub+intervals[1],sub+intervals[2],sub+12][i];
    const push=(pos,midi,length,gain,instrument,pan=0,accent=0)=>{
      const groove=Math.abs(pos%1-.5)<.0001?swing:0;
      const drift=feel*Math.sin(1.31*bar+pos*5+pan*3)*Math.min(1,pos*3);
      const at=bar*beats+pos+groove+drift+accent;
      const velocity=1+.049*Math.sin(bar*3.65+pos*1.15+midi*.17);
      events.push({at,midi,length,gain:velocity*gain,instrument,pan});
    };
    const grid=(line,fn)=>{
      const unit=beats/line.length;
      for(let i=0;i<line.length;i++) {
        if('.-'.includes(line[i]))continue;
        let j=i+1;
        while(line[j]==='-')j++;
        fn(line[i],i*unit,(j-i)*unit,i);
      }
    };
    const playDrum=(pos,voice,gain,pan)=>push(pos,0,.4,drumGain[voice]*gain,voice,pan);
    // Leave the opening and end of each four-bar statement recognisable
    // even on a short visit. A break exposes the picking pattern.
    if (!solo || phrase===3) for(const [voice,pattern] of Object.entries(rhythm)){
      if(intro && phrase<2 && !['shaker','hat','tick','ride','frame','pedal'].includes(voice))continue;
      const pan=['kick','soft','deep','club','cajon','frame'].includes(voice)?0:
        ['shaker','ride','tamb','clave'].includes(voice)?.39:voice==='hat'||voice==='tick'?-.26:.095;
      grid(pattern,(ch,p)=>{
        if(phrase===3&&p>beats-.85&&driving)return;
        if(quiet&&bar%2)return;
        const v=ch==='X'?1:ch==='x'?.77:.41;
        playDrum(p,voice,v*strength,pan);
      });
    }
    if(!quiet && phrase===3 && !intro && bar<bars-1) {
      const fill=driving?['high','snare','tom','snare']:id==='harbor'?['bongo','conga','clave']:['rim','brush'];
      fill.forEach((voice,i)=>playDrum(beats-1+i/fill.length,voice,.4+i*.093,i%2?.24:-.21));
    }
    if(['victory','tournament'].includes(id) && phrase===3){
      for(let i=0;i<6;i++)playDrum(beats-.75+i*.125,'snare',.17+.067*i,.1);
    }
    if(!phrase&&!intro&&!solo&&(driving||id==='victory'||id==='tournament'))
      playDrum(0,'crash',.78,.32);
    if(!(intro&&phrase===0) && !(id==='pause'&&bar%2)) {
      const line=solo?'0-------':chart.bass;
      grid(line,(ch,p,len,i)=>{
        if(phrase===3&&p>=beats-.5&&!quiet)return;
        const note=chordTone(+ch);
        const pitch=bass==='bow'?note+12:note;
        push(p,pitch,len*(bass==='bow'?.98:.86),(.143+(driving?.035:0))*strength*(i?.83:1),bass,-.025);
      });
      if(phrase===3&&!quiet&&!intro&&!solo){
        const nextCell=parts[form[(bar+1)%bars/4]][1];
        const nextBass=around(degree(+chords[nextCell][0]-1),32);
        if(bass!=='bow')push(beats-.42,nextBass-1,.32,.081,bass,0);
      }
    }
    // The strings and sustained keys do not run continuously under every ensemble.
    const strings=['defeat','story-day','story-night','tournament','clutch','victory','trial'].includes(id);
    if((quiet&&id!=='map') || (strings&&(other||variation||intro)) || (['menu','online','neon'].includes(id)&&other)) {
      for(let i=0;i<3;i++)push(.02*i,tone(i),beats+.04,
        (quiet?.032:.023)*(solo?.74:1),strings?'bow':'pad',[-.5,.1,.55][i]);
    }
    if(!solo&&!(intro&&phrase===0))grid(chart.comp,(_,p,len,i)=>{
      if(quiet&&id!=='map'&&phrase%2===0)return;
      if((id==='bamboo'||id==='clutch'||id==='trial')&&i===0)return;
      const strum=['nylon','mute','guitar','koto'].includes(comp);
      const voices=driving&&comp!=='rhodes'?2:3;
      const gate=strum?.37:quiet?1.23:id==='team'?.68:.55;
      for(let j=0;j<voices;j++) {
        const idx=strum&&(i%4>=2)?voices-1-j:j;
        push(p,tone(idx),gate*(1-j*.052),.042*strength*(j===0?1:.81),comp,-.39+.08*j,
          j*(strum?.017:.006));
      }
    });
    const picker=({menu:'harp',team:'mute',arena:'guitar',harbor:'mute',neon:'prism',
      online:'pulse',defeat:'harp',map:'harp',pause:'harp',tournament:'piano',trial:'koto',clutch:'strings'})[id]||comp;
    if(quiet||intro||other||variation||solo||['bamboo','sunset','story-day','trial','clutch'].includes(id)){
      grid(chart.pick,(ch,p,len,i)=>{
        if(!solo&&phrase===3&&p>beats-.85)return;
        const lift=picker==='prism'||picker==='harp'||picker==='koto'||picker==='marimba'?12:0;
        const register=id==='pause'||id==='story-night'?-12:0;
        const val=+ch;
        const k=phrase===2&&i%2?(val+1)%harmony.length:val;
        const pitch=tone(k)+lift+register;
        push(p,pitch,len*(quiet?1.84:1.02),(solo?.093:quiet?.052:.044)*(i%2?.82:1),
          picker,.35+.17*Math.sin(i+bar));
      });
    }
    if(solo){
      // One solo line in the space vacated by the theme.
      [0,.5,.75].forEach((fraction,i)=>{
        if(i===1&&phrase%2===0)return;
        const pitch=tone((phrase+2-i)%3)+(id==='defeat'?0:12);
        push(fraction*beats,pitch,i===0?beats*.48:beats*.22,.089,answer,-.18);
      });
      continue;
    }
    const line=melody[cell];
    grid(line,(ch,p,len,i)=>{
      if(intro&&phrase<3&&i>2)return;
      if(part==='z'&&phrase===3 && p>beats*.62)return;
      const d='vwx123456789ABCDE'.indexOf(ch)-3;
      if(d< -3)throw Error('Bad note '+ch+' in '+id);
      let pitch=degree(d);
      if(symbol.endsWith('D')&&(d+7)%7===6)pitch++; // raised leading note
      const leadVoice=other?answer:lead;
      if(leadVoice==='box'||leadVoice==='prism')pitch+=12;
      if(id==='defeat'&&other)pitch-=12;
      if(id==='story-night'&&!other)pitch-=12;
      if(variation&&phrase===2&&p>=beats*.5&&pitch<70)pitch+=12;
      const gate=driving?.73:id==='harbor'?.79:quiet?.98:.9;
      const accent=(p===0||p===beats/2)?1:i%2?.82:.94;
      const velocity=(quiet?.119:.139)*accent*(intro?.76:1);
      const pan=id==='rally'?(i%3===0?-.34:.32):other?.135:-.09;
      if((leadVoice==='flute'||leadVoice==='koto') && phrase%2 && len>=1 && p>.16)
        push(p-.12,degree(d+1),.11,.064,leadVoice,pan);
      push(p,pitch,len*gate,velocity,leadVoice,pan);
      if(variation&&len>=.74&&i%2===0) {
        const lower=tone(1)+(pitch>76?12:0);
        if(Math.abs(pitch-lower)>=3)push(p+.018,lower,len*.78,.044,answer,.24);
      }
    });
    if(part==='z'&&phrase===3)push(beats-.37,degree(-3),.31,.079,answer,.19);
    // Antiphonal response in the space left by a held note or a rest.
    if(!intro && phrase%2 && part!=='z' && !quiet && !other){
      const hand=answer==='prism'||answer==='flute'?12:0;
      push(beats-1,tone(1)+hand,.31,.054,answer,.4);
      push(beats-.5,tone(2)+hand,.38,.069,answer,.3);
    }
  }
  return {track:tr,events:events.sort((a,b)=>a.at-b.at),sections};
}
module.exports={arrangement};
