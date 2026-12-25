/* Original racket/court Foley. Shared by WebAudio and the WeChat WAV builder. */
(function(G){
  'use strict';
  const RATE=44100, TAU=Math.PI*2, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const profiles={
    touch:[.12,.44,2100,.014,.44,.19], hit:[.19,.76,1780,.025,1.28,.42],
    perfect:[.22,.84,2120,.031,1.72,.55], power:[.28,.89,1720,.032,2.65,.64],
    kill:[.17,.85,2320,.021,2.15,.42], mishit:[.17,.52,820,.011,.42,.13],
    brush:[.13,.45,1490,.009,.34,.12], drive:[.15,.79,1920,.017,1.52,.36]
  };
  function render(kind,variation=0){
    const p=profiles[kind],motion=kind.startsWith('swing'),heavy=kind==='swing-power',step=kind.startsWith('step');
    const paper=['office-return','paper-fold','paper-glide'].includes(kind);
    const duration=paper?(kind==='paper-glide'?.31:.24):p?.[0]||(motion?(heavy?.18:.13):kind==='net'?.2:step?.14:.17);
    const x=new Float64Array(Math.ceil(RATE*duration));let seed=2166136261;
    for(const c of kind+variation)seed=Math.imul(seed^c.charCodeAt(0),16777619);
    const noise=Float64Array.from(x,()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;});
    function burst(at,amp,decay,low,high,attack=.00035){
      let a=0,b=0;const l=1-Math.exp(-TAU*low/RATE),h=1-Math.exp(-TAU*high/RATE);
      for(let i=0;i<x.length;i++){a+=h*(noise[i]-a);b+=l*(a-b);const t=i/RATE-at;if(t>=0)x[i]+=(a-b)*amp*(1-Math.exp(-t/attack))*Math.exp(-t/decay);}
    }
    function mode(freq,amp,decay,at=0){
      const k=1+(variation-1)*.022;
      for(let i=Math.ceil(at*RATE);i<x.length;i++){const t=i/RATE-at;x[i]+=Math.sin(TAU*freq*k*t)*amp*(1-Math.exp(-t/.00035))*Math.exp(-t/decay);}
    }
    function dropTone(f0,f1,amp,decay,at=0){
      let ph=0;const start=Math.ceil(at*RATE);
      for(let i=start;i<x.length;i++){const t=(i-start)/RATE,f=f1+(f0-f1)*Math.exp(-t/.014);ph+=TAU*f/RATE;x[i]+=Math.sin(ph)*amp*(1-Math.exp(-t/.0004))*Math.exp(-t/decay);}
    }
    if(p){
      // 球头撞击 + 高磅线床张力泛音 + 扣杀低频胸腔冲击与破空抽响
      const soft=kind==='touch'||kind==='brush', body=soft?.24:kind==='mishit'?.78:kind==='power'?.76:.58;
      burst(0,p[4],soft?.0018:kind==='power'?.0034:.0028,1650,11200);
      burst(.0005,body,kind==='power'?.013:.0065,260,2350);
      for(const [ratio,gain] of [[1,1],[1.49,.45],[2.19,.22],[3.04,.10]])mode(p[2]*ratio,p[5]*gain,p[3]/Math.sqrt(ratio));
      if(kind==='hit'){dropTone(310,185,.22,.014,0);}
      if(kind==='perfect'){dropTone(360,210,.26,.016,0);mode(p[2]*2.0,.28,.034,.001);mode(p[2]*3.0,.13,.024,.002);}
      if(kind==='power'){
        dropTone(172,76,.62,.038,0);
        dropTone(360,175,.38,.024,.0008);
        mode(2580,.28,.022,.0008);
        burst(.0012,.76,.022,1500,9800);
        burst(.006,.48,.038,850,5600);
      }
      if(kind==='kill'){
        dropTone(240,120,.38,.018,0);
        mode(2760,.34,.017,0);
        burst(.0008,.68,.014,2400,11800);
      }
      mode(kind==='mishit'?410:620,kind==='power'?.36:soft?.055:.16,.013);
      burst(.004,kind==='power'?.52:soft?.09:.18,.022,1100,6800);
      if(kind==='brush'){burst(.003,.60,.016,2650,8400,.002);burst(.015,.22,.010,3100,9300);}
      if(kind==='drive'){dropTone(430,240,.30,.012,0);burst(.0008,.82,.007,1300,6200);}
      if(kind==='mishit'){mode(730,.24,.010,.004);burst(.011,.24,.0045,250,1300);}
      // Cork compression, frame flex and the two string directions decay at
      // different rates. A slice rolls along the strings instead of ringing.
      const rim=kind==='mishit', hard=kind==='power'||kind==='kill';
      dropTone(hard?1050:880,soft?430:515,soft?.11:rim?.13:.31,.0058,.00065);
      if(!rim){
        mode(p[2]*.987,p[5]*.27,p[3]*1.14,.0014);
        mode(p[2]*.52,p[5]*.38,p[3]*.70,.0022);
        burst(.003,soft?.15:hard?.37:.23,hard?.032:.014,1900,7400,.003);
      }
    }else if(paper){
      if(kind==='office-return'){
        burst(0,.8,.007,330,2800);mode(410,.18,.016);burst(.026,.22,.013,1400,5400);
      }else{
        burst(0,.6,.025,1900,10500,.005);burst(.06,.35,.032,1100,7200,.004);
        if(kind==='paper-glide'){burst(.13,.38,.047,1700,6800,.008);mode(1450,.035,.05,.1);}
        else{burst(.12,.3,.016,2400,9500,.002);mode(2100,.04,.02,.09);}
      }
    }else if(motion){
      let lo=0,hi=0;for(let i=0;i<x.length;i++){lo+=(heavy?.06:.08)*(noise[i]-lo);hi+=(heavy?.74:.65)*(noise[i]-hi);const u=i/(x.length-1);x[i]=(hi-lo)*Math.sin(Math.PI*u)**(heavy?3.4:2.6);}
    }else if(kind==='net'){
      burst(0,.72,.009,340,2500);mode(218,.12,.028);
      for(const [at,amp] of [[.016,.30],[.036,.16],[.058,.08]])burst(at,amp,.009,520,3400,.002);
    }else if(kind==='net-tape'){
      burst(0,.68,.0035,1100,5600);mode(780,.21,.018);mode(1260,.09,.010);
      burst(.012,.21,.014,420,2600,.002);
    }else if(kind==='floor'){
      burst(0,.8,.005,680,6000);mode(720,.16,.012);burst(.051,.12,.004,850,3900);
    }else if(kind==='skid'){
      burst(0,.78,.022,1000,6800,.0015);
      dropTone(2040,1180,.19,.025,.004);
      dropTone(1580,950,.13,.019,.033);
    }else if(kind==='jump'||kind==='land'){
      const down=kind==='land';
      dropTone(down?210:350,down?94:165,down?.43:.26,down?.025:.014);
      burst(0,.66,.01,180,2250);
      burst(down?.023:.010,down?.48:.34,.012,750,5100);
      mode(down?312:435,.13,.016,.002);
    }else if(step&&kind!=='step'){
      if(kind==='step-snow'){burst(0,.7,.025,1400,6000,.003);burst(.035,.3,.016,700,3500,.002);}
      else{burst(0,.6,.009,180,2400);mode(kind==='step-deck'?175:320,.25,.025);mode(kind==='step-deck'?420:850,.09,.012,.006);burst(.016,.13,.015,1900,4900);}
    }else{
      burst(0,.75,kind==='land'?.019:.008,130,1900);mode(235,.17,.015);
      if(kind==='step'){mode(1680,.04,.012,.018);mode(2130,.02,.013,.018);}
      burst(.014,.12,.017,2100,5900);
    }
    // Very short court reflections; no booming bass or long synthetic tail.
    const dry=x.slice();for(const [delay,gain] of [[.014,.07],[.031,-.035],[.058,.018]]){const n=Math.round(delay*RATE);for(let i=n;i<x.length;i++)x[i]+=dry[i-n]*gain;}
    let dc=0,prev=0,peak=0;for(let i=0;i<x.length;i++){const v=x[i];dc=v-prev+.996*dc;prev=v;x[i]=Math.tanh(dc*.85)*Math.min(1,i/8,(x.length-i-1)/440);peak=Math.max(peak,Math.abs(x[i]));}
    const level=paper?.32:p?.[1]||(motion?(heavy?.42:.28):step?.24:kind==='net'?.34:.38);
    return Float32Array.from(x,v=>peak?v/peak*level:0);
  }
  const api={RATE,render};if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else (G.YY=G.YY||{}).Foley=api;
})(typeof window!=='undefined'?window:globalThis);
