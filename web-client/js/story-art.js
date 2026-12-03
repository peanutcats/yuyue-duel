/* 羽跃对决 · 故事美术：与比赛共用人物骨骼、明亮轮廓和球馆灯光。 */
(function(G){
'use strict';const Y=G.YY,T=Math.PI*2;
const P={ink:'#0b1225',deep:'#080e20',blue:'#20375c',cyan:'#5fd4ff',gold:'#ffcf4a',white:'#f5f7fc',red:'#ff5d6c',purple:'#b59cff'};
const ART={},CG={};
function defineArt(target,id,build){
 Object.defineProperty(target,id,{enumerable:true,configurable:true,get(){
  const art=build();
  Object.defineProperty(target,id,{value:art,enumerable:true,configurable:true,writable:true});
  return art;
 }});
}
function sheet(id,name){
 const shapes=[];const push=s=>shapes.push(s);
 const rect=(x,y,w,h,fill,rx=0,stroke=null,width=1)=>push({type:'rect',x,y,w,h,fill,rx,stroke,width});
 const oval=(x,y,rx,ry,fill,stroke=null,width=1,rotate=0)=>push({type:'ellipse',x,y,rx,ry,fill,stroke,width,rotate});
 const poly=(points,fill,stroke=null,width=1)=>push({type:'poly',points,fill,stroke,width});
 const line=(points,stroke=P.white,width=2)=>poly(points,null,stroke,width);
 const path=(ops,fill,stroke=null,width=1)=>push({type:'path',ops,fill,stroke,width});
 const label=(x,y,text,size=22,fill=P.white,extra={})=>push({type:'text',x,y,text,size,fill,weight:800,...extra});
 const grad=(x,y,x2,y2,colors)=>({kind:'linear',v:[x,y,x2,y2],stops:colors.map((c,i)=>[i/(colors.length-1),c])});
 const glow=(x,y,r,col)=>rect(x-r,y-r,r*2,r*2,{kind:'radial',v:[x,y,0,x,y,r],stops:[[0,col],[1,col.slice(0,7)+'00']]});
 const actor=(id,x,y,k=210,mood='smile',face=1,extra={})=>push({type:'actor',id,x,y,k,mood,face,...extra});
 const feather=(x,y,k=1,side=1,fill='#effaff')=>{path([['M',x,y+66*k],['Q',x-side*52*k,y+4*k,x-side*19*k,y-57*k],['Q',x+side*21*k,y-91*k,x+side*24*k,y-23*k],['Q',x+side*31*k,y+28*k,x,y+66*k]],fill,'#344c7166',1);line([[x,y+85*k],[x-side*2*k,y-53*k]],'#94c7dd',1.8);for(let i=0;i<7;i++)line([[x,y+45*k-i*13*k],[x+side*(24-i)*k,y+24*k-i*13*k]],'#81b0cc66',1);};
 const shuttle=(x,y,k=1)=>{oval(x,y+12*k,28*k,6*k,'#060b1c55');for(let i=-3;i<=3;i++)poly([[x+i*3*k,y],[x+(i*10-7)*k,y-52*k-Math.abs(i)*3*k],[x+(i*10+6)*k,y-54*k-Math.abs(i)*3*k],[x+(i+1)*3*k,y]],i%2?'#d6f1ff':'#f6fcff','#9ac4df',.8*k);oval(x,y+2*k,16*k,13*k,grad(x,y-11*k,x,y+15*k,['#ffefb6','#d5a66b']),P.ink,1.5*k);rect(x-17*k,y-7*k,34*k,7*k,P.red,2*k);};
 const racket=(x,y,k=1,c=P.cyan,broken=false)=>{oval(x+5*k,y+5*k,34*k,46*k,null,P.ink,8*k,-.15);oval(x,y,34*k,46*k,null,c,5*k,-.15);oval(x-1*k,y-1*k,30*k,42*k,null,'#e7f8ff',1.3*k,-.15);line([[x+5*k,y+46*k],[x+13*k,y+116*k]],'#93adc6',5*k);line([[x+13*k,y+93*k],[x+16*k,y+124*k]],P.ink,11*k);for(let i=-3;i<=3;i++){line([[x+i*7*k,y-32*k],[x+(broken?i*14:i*7+4)*k,y+(broken?-65:32)*k]],'#cfeeff99',.8*k);if(!broken)line([[x-26*k,y+i*9*k],[x+27*k,y+i*9*k]],'#cfeeff88',.8*k);} };
 const bow=(x,y,k=1,c='#ff73ae')=>{path([['M',x,y],['Q',x-68*k,y-55*k,x-58*k,y+3*k],['Q',x-54*k,y+43*k,x,y],['Q',x+69*k,y-50*k,x+61*k,y+5*k],['Q',x+48*k,y+41*k,x,y]],c,'#812e68',2*k);oval(x,y,11*k,13*k,'#ffb4dc','#812e68',2*k);path([['M',x-4*k,y+8*k],['Q',x-17*k,y+43*k,x-33*k,y+57*k],['M',x+5*k,y+8*k],['Q',x+22*k,y+43*k,x+41*k,y+53*k]],null,c,9*k);};
 const goose=(x,y,k=1)=>{oval(x,y+29*k,48*k,8*k,'#08122944');oval(x,y,41*k,25*k,grad(x,y-24*k,x,y+23*k,['#fff','#c6dfed']),P.ink,2*k);path([['M',x+22*k,y],['Q',x+43*k,y-35*k,x+34*k,y-63*k],['Q',x+50*k,y-82*k,x+62*k,y-64*k],['L',x+58*k,y-14*k],['Q',x+51*k,y+22*k,x+22*k,y+16*k]],'#f6fcff',P.ink,2*k);oval(x+50*k,y-65*k,13*k,12*k,'#fff');poly([[x+62*k,y-67*k],[x+81*k,y-62*k],[x+61*k,y-57*k]],'#ffaf3f',P.ink,1);oval(x+53*k,y-68*k,2.7*k,3*k,P.ink);line([[x-9*k,y+21*k],[x-13*k,y+37*k],[x+1*k,y+37*k]],'#ed943b',4*k);line([[x+13*k,y+20*k],[x+18*k,y+37*k],[x+30*k,y+37*k]],'#ed943b',4*k);};
 const bun=(x,y,k=1)=>{oval(x,y+9*k,28*k,6*k,'#241f3440');path([['M',x-26*k,y+4*k],['Q',x-22*k,y-22*k,x,y-23*k],['Q',x+27*k,y-18*k,x+28*k,y+4*k],['Q',x+5*k,y+21*k,x-26*k,y+4*k]],grad(x,y-22*k,x,y+18*k,['#fff7d9','#d9a97b']),'#846350',1.5*k);for(let i=-1;i<=1;i++)path([['M',x,y-19*k],['Q',x+i*17*k,y-8*k,x+i*13*k,y+4*k]],null,'#c69c75',1.2*k);};
 const basket=(x,y,k=1)=>{rect(x-66*k,y-26*k,132*k,49*k,grad(x,y-25*k,x,y+24*k,['#edb965','#9a5c32']),12*k,P.ink,2);oval(x,y-26*k,66*k,17*k,'#f3ca83',P.ink,2);for(let i=-5;i<=5;i++)line([[x+i*11*k,y-7*k],[x+i*11*k,y+17*k]],'#845032',2*k);oval(x,y+21*k,63*k,8*k,null,'#6d472e',2);};
 const window=(x,y,w,h,night=false)=>{rect(x-8,y-8,w+16,h+16,P.ink,4);rect(x,y,w,h,grad(x,y,x+w,y+h,night?['#142754','#4766a0']:['#78c5ed','#d6eaff']),1,'#6785a6',2);poly([[x+8,y+8],[x+w*.48,y+8],[x+w*.13,y+h-8],[x+8,y+h-8]],'#e2f7ff20');line([[x+w/2,y],[x+w/2,y+h]],'#223653',7);line([[x,y+h*.53],[x+w,y+h*.53]],'#223653',7);};
 const floor=(y,cold=false)=>{rect(0,y,1280,720-y,grad(0,y,0,720,cold?['#365482','#152641']:['#a87551','#684b43']));for(let i=-10;i<=10;i++)line([[640+i*42,y],[640+i*160,720]],cold?'#8ebde426':'#efc99d30',1.5);for(let i=0;i<5;i++)line([[0,y+15+i*i*11],[1280,y+15+i*i*11]],'#07152930',2);};
 const net=(y=440)=>{line([[205,y-88],[205,y+143]],'#101a31',9);line([[1074,y-88],[1074,y+143]],'#101a31',9);rect(205,y-85,870,100,'#06122640');for(let i=0;i<44;i++)line([[205+i*20,y-85],[205+i*20,y+15]],'#e6f6ff40',1);for(let i=0;i<6;i++)line([[205,y-85+i*20],[1075,y-85+i*20]],'#e6f6ff40',1);rect(201,y-89,878,8,'#f4faff',2);};
 const tree=(x,y,k=1)=>{path([['M',x,y],['Q',x+15*k,y-100*k,x-8*k,y-218*k]],null,'#22334c',18*k);for(let i=0;i<14;i++)oval(x+Math.sin(i*4.6)*91*k,y-222*k+Math.cos(i*2.9)*63*k,64*k,41*k,['#18475a','#216b75','#3e9390'][i%3]);};
 const water=(y,night=false)=>{rect(0,y,1280,720-y,grad(0,y,0,720,night?['#194478','#0b2343']:['#5297c5','#234c77']));for(let i=0;i<85;i++){const xx=(i*173)%1280,yy=y+9+(i*41)%(720-y-10);line([[xx,yy],[xx+22+i%6*19,yy]],i%5===0?'#ffcf4a55':'#99d8ff33',1+i%2);} };
 const sky=(night=false)=>{rect(0,0,1280,720,grad(0,0,0,720,night?['#080f2d','#293c70','#8c608b']:['#34669a','#91c4e6','#f4c799']));if(night)for(let i=0;i<95;i++)oval((i*137.71)%1280,24+(i*67.3)%360,.6+i%3*.5,.6+i%3*.5,i%4?'#d9eeff99':'#ffdb8d');};
 const lamp=(x,y,r=160)=>{glow(x,y,r,'#ffc96b50');oval(x,y,12,7,'#fff4ca');line([[x,y-3],[x,y-65]],P.ink,4);};
 const jar=(x,y,k=1,txt='')=>{glow(x,y-35*k,60*k,'#5fd4ff19');rect(x-34*k,y-79*k,68*k,102*k,grad(x-34*k,y,x+34*k,y,['#86bcef40','#22365718','#a3eaff55']),14*k,'#9fdaff99',1.7*k);rect(x-36*k,y-87*k,72*k,13*k,'#253955',4*k,'#91aaca',1);line([[x-23*k,y-60*k],[x-23*k,y+3*k]],'#f1fcff88',3*k);shuttle(x,y-5*k,.46*k);rect(x-27*k,y,54*k,17*k,'#e5d4b5',3*k);if(txt)label(x,y+12*k,txt,8*k,P.ink,{align:'center'});};
 const machine=(x,y,k=1)=>{glow(x,y-40*k,230*k,'#5fd4ff40');rect(x-150*k,y,300*k,76*k,grad(x,y,x,y+76*k,['#455b82','#16223e']),18*k,P.ink,4);rect(x-70*k,y+16*k,130*k,35*k,'#07142a',7);for(let i=0;i<12;i++)rect(x-57*k+i*9*k,y+(25-i%4*2)*k,5*k,(12+i%4*3)*k,P.cyan,1);oval(x+104*k,y+33*k,17*k,17*k,P.gold,P.ink,3);basket(x,y-48*k,1.78*k);for(const dir of [-1,1]){line([[x+dir*110*k,y-83*k],[x+dir*174*k,y-159*k],[x+dir*131*k,y-206*k]],P.ink,22*k);line([[x+dir*110*k,y-83*k],[x+dir*174*k,y-159*k],[x+dir*131*k,y-206*k]],'#b6d1e7',13*k);oval(x+dir*174*k,y-159*k,14*k,14*k,P.cyan,P.ink,3);}};
 const finish=()=>{rect(0,0,1280,720,{kind:'radial',v:[640,310,160,640,360,810],stops:[[0,'#050b1900'],[1,'#050b1955']]});};
 return{id,name,width:1280,height:720,shapes,rect,oval,poly,line,path,label,grad,glow,actor,feather,shuttle,racket,bow,goose,bun,basket,window,floor,net,tree,water,sky,lamp,jar,machine,finish};
}
function makeScene(id,name,kind,night=false){
 const a=sheet(id,name),{rect,oval,poly,line,path,label,grad,glow,feather,shuttle,racket,bow,goose,bun,basket,window,floor,net,tree,water,sky,lamp,jar,machine}=a;
 const indoors=['shop','backroom','bakery','stream','fitness','classroom','locker','warehouse','jars','gym','young','winter','historic','auditorium','league'].includes(kind);
 if(indoors){rect(0,0,1280,720,grad(0,0,0,720,night?['#101a34','#354367']:['#243a61','#5e7697']));floor(495,['winter','league','jars','warehouse'].includes(kind));for(let i=0;i<10;i++)line([[0,60+i*43],[1280,60+i*43]],'#bdd7f315',1);poly([[0,0],[1280,0],[1130,85],[150,85]],'#0c172d');line([[150,85],[1130,85]],'#8eb8e133',2);}
 else sky(night||['roof','memory','empty'].includes(kind));
 if(kind==='shop'||kind==='backroom'){
  window(58,120,295,325,night);poly([[60,130],[340,130],[790,720],[0,720]],night?'#88b9ff0c':'#ffd9a61c');rect(32,70,359,45,P.ink,7,'#6683a1',2);label(212,101,'丁记穿线铺',26,P.gold,{align:'center'});
  rect(422,105,784,284,'#182943',10,'#7186a266',2);for(let i=0;i<30;i++)for(let j=0;j<8;j++)oval(439+i*25,123+j*32,1.5,1.5,'#a4c2e54d');
  if(kind==='shop'){for(let i=0;i<7;i++){racket(478+i*108,190,.65,[P.red,P.cyan,P.gold,P.purple][i%4]);rect(451+i*108,289,59,37,'#f2e7c9',4);label(480+i*108,313,['24 磅','26 磅','待取'][i%3],13,'#23334c',{align:'center'});}}
  else{rect(449,122,267,198,'#eadbb4',4);label(480,162,'听球机 · 第十六稿',19,'#33425b');for(let i=0;i<5;i++)line([[476,198+i*21],[659-i%2*45,198+i*21]],'#6988a5',2);poly([[726,320],[865,190],[969,321]],null,P.cyan,2);}
  for(const x of [404,1145])rect(x,502,23,201,P.ink,3);rect(379,455,834,55,grad(0,455,0,510,['#d5a16a','#78503b']),8,P.ink,4);rect(408,512,302,98,'#3a4b63',6,P.ink,3);for(let i=0;i<2;i++){rect(421,522+i*42,276,35,'#52647a',4);rect(534,532+i*42,43,7,'#b9c8d5',3);}
  if(kind==='backroom')machine(852,397,.82);else{rect(704,395,265,61,'#1c2940',14,'#7898ba',3);racket(834,332,1.25,P.red);line([[732,354],[680,416],[742,428]],'#b9d0e4',13);for(const x of [728,935])oval(x,424,11,11,P.gold,P.ink,2);}
  for(let i=0;i<4;i++){oval(1126+i*13,433,26,26,null,[P.cyan,P.red,P.gold][i%3],6);}
  rect(70,478,197,131,'#213956',12,'#557ba2',2);label(170,523,'鹅湾的夏天',22,P.white,{align:'center'});shuttle(168,587,.75);lamp(818,102,330);glow(320,360,250,'#5fd4ff22');
 }else if(kind==='bakery'){
  window(855,128,326,294,night);rect(76,98,680,100,grad(0,98,0,198,['#c54b51','#7c2c40']),14,P.ink,5);label(416,166,'王 记 包 子',53,'#ffe3a2',{align:'center'});for(const x of [91,743]){rect(x,197,26,222,'#ffcb7055',3);lamp(x+13,214,100);}
  rect(90,459,1099,67,grad(0,459,0,526,['#d99a58','#8a4d38']),9,P.ink,5);rect(117,526,1042,170,'#263d59',6,P.ink,3);for(let i=0;i<6;i++)rect(134+i*169,543,151,117,'#344e69',5,'#496781',2);
  for(let i=0;i<3;i++)for(let j=0;j<4-i;j++)basket(233+i*205,434-j*48,1.02);for(let i=0;i<8;i++)bun(763+i%4*83,424+Math.floor(i/4)*28,.64);
  rect(855,232,239,122,'#f6e8c4',8);label(975,267,'早 高 峰',24,'#8f443b',{align:'center'});label(975,307,'肉包 · 菜包 · 豆沙包',16,'#4d5065',{align:'center'});rect(683,448,76,30,'#f6edd2',3);label(721,469,'确认单',12,'#3a475c',{align:'center'});for(let i=0;i<6;i++){path([['M',211+i*122,327],['C',175+i*122,262,242+i*122,245,212+i*122,213]],null,'#ffe6bd18',12);glow(212+i*122,302,100,'#ffc26b15');}lamp(594,85,360);
 }else if(['river','ferry','island','square','market'].includes(kind)){
  const evening=night||kind==='market';sky(evening);oval(967,173,53,53,evening?'#ffe7a4':'#fff0b5');glow(967,173,218,'#ffcf4a35');
  poly([[0,315],[193,252],[336,292],[560,223],[764,303],[1016,264],[1280,305],[1280,390],[0,390]],evening?'#24365c':'#4e7691');
  for(let i=0;i<12;i++){const x=i*119-20,h=50+i%4*19;rect(x,358-h,105,h,evening?'#203456':'#6789a3');poly([[x-8,358-h],[x+48,330-h],[x+114,358-h]],evening?'#13233e':'#365b7a');for(let j=0;j<3;j++)rect(x+12+j*28,368-h,14,23,evening?'#ffd17999':'#b9d8e8');}
  water(358,evening);for(let i=0;i<15;i++)line([[901-i*11,380+i*9],[1027+i*13,380+i*9]],'#ffda8630',3);
  if(kind==='ferry'){poly([[120,551],[1096,450],[976,654],[266,708]],'#121d34',P.ink,5);poly([[164,549],[1043,473],[925,620],[283,657]],grad(0,480,0,670,['#ce9566','#6e4940']),P.ink,3);for(let i=0;i<16;i++)line([[199+i*50,548-i*4],[289+i*40,650-i*2]],'#4c3741',3);line([[700,313],[881,683]],'#263752',10);rect(299,447,143,69,'#253f5a',5);shuttle(339,463,.6);shuttle(391,457,.6);path([['M',0,638],['Q',89,675,186,627]],null,'#d6ddec',7);}
  else {poly([[0,494],[1280,442],[1280,720],[0,720]],grad(0,460,0,720,['#6d7e94','#354b68']));for(let i=0;i<5;i++)line([[0,502+i*43],[1280,450+i*47]],'#b7c9da22',3);tree(1210,488,1.25);}
  if(kind==='river'||kind==='island'){line([[257,556],[257,332]],'#b29067',9);line([[1049,525],[1049,317]],'#b29067',9);path([['M',257,343],['Q',653,374,1049,329]],null,'#e7f6ff',4);for(let i=0;i<24;i++){const x=20+i*10;path([['M',x,648],['Q',x-20,563,x+3,481-i%4*21]],null,i%2?'#194d60':'#327674',5);}shuttle(671,576,.7);if(kind==='island'){rect(812,398,321,45,'#2e5467',6,'#679aab',2);label(972,429,'江心洲青少年训练点',21,P.white,{align:'center'});}else goose(1108,632,.55);}
  if(kind==='square'||kind==='market'){
   for(let i=0;i<4;i++){const x=71+i*308;rect(x,423,255,153,grad(x,423,x,576,['#45668b','#1e3554']),7,P.ink,3);poly([[x-13,417],[x+20,327],[x+230,327],[x+267,417]],['#cc5b6e','#e1ab54','#587cb7','#975f93'][i%4],P.ink,3);for(let j=0;j<6;j++)rect(x+j*43,417,38,19,'#fff2cf',1);}
   path([['M',0,104],['Q',640,285,1280,104]],null,P.ink,3);for(let i=0;i<16;i++)lamp(i*84,111+Math.sin(i/15*Math.PI)*88,60);
   if(kind==='market'){rect(729,509,372,58,'#253758',8,'#5c7fa7',2);for(let i=0;i<5;i++)bow(773+i*70,536,.36,[P.red,P.cyan,P.purple,P.gold,'#ff9ad6'][i]);label(912,477,'冉冉的手作',24,P.white,{align:'center'});}else{rect(424,262,444,69,'#213a60',12,P.gold,2);label(646,309,'鹅湾杯 · 报名处',33,P.gold,{align:'center'});}goose(178,629,.7);
  }
 }else if(kind==='roof'){
  sky(true);for(let i=0;i<19;i++){const x=i*77-20,h=80+i%6*26;rect(x,493-h,73,h,'#142440');for(let j=0;j<3;j++)for(let k=0;k<4;k++)rect(x+8+j*21,510-h+k*24,8,11,(j+k+i)%3?'#5679ac44':'#ffcb7d77');}floor(563,true);line([[0,469],[1280,469]],'#8ca8cb',5);line([[0,538],[1280,538]],'#273c60',8);for(let i=0;i<14;i++)line([[i*100,468],[i*100,580]],'#3a537a',5);
  for(const xx of [709,871,792])line([[785,434],[xx,660]],P.ink,9);poly([[686,359],[909,299],[931,362],[705,423]],grad(700,350,920,400,['#a0bfdc','#3e5b80']),P.ink,4);oval(917,332,16,33,'#112039',P.cyan,3,-.25);rect(226,586,350,79,'#1f3353',9,'#58789d',2);rect(264,550,180,36,'#e5edf7',4);label(355,575,'第 37 页',18,'#3e5980',{align:'center'});glow(884,328,220,'#5fd4ff18');if(night){for(let i=0;i<60;i++)line([[(i*131)%1280,(i*73)%550],[(i*131)%1280-14,(i*73)%550+38]],'#9fc4ff36',1.6);}else{oval(1014,140,49,49,'#fff0bd');glow(1014,140,155,'#ffcf4a25');}
 }else if(kind==='farm'||kind==='quarry'){
  sky(false);poly([[0,371],[257,297],[455,355],[736,282],[1280,343],[1280,720],[0,720]],grad(0,300,0,720,['#579b8d','#254e65']));
  if(kind==='farm'){rect(784,314,364,212,'#6d8b9d',7,P.ink,4);poly([[731,316],[969,172],[1202,316]],'#3b577c',P.ink,5);rect(888,369,120,157,'#162f43',11);label(966,353,'刘 家 鹅 场',26,'#ffe5ab',{align:'center'});for(let i=0;i<10;i++)goose(83+(i*149)%1040,437+(i*61)%183,.35+i%3*.1);goose(498,627,1.2);for(let i=0;i<42;i++)line([[(i*97)%1280,475+(i*53)%230],[(i*97)%1280-6,461+(i*53)%230]],'#89c4a955',2);}
  else{poly([[0,82],[338,22],[438,107],[513,80],[700,409],[570,519],[0,545]],grad(0,0,640,540,['#b8c6d5','#596c87']),P.ink,4);for(let i=0;i<11;i++)line([[0,100+i*38],[340+i*20,85+i*41],[612,431+i*5]],i%2?'#d7e2ec55':'#2b3c5b66',3);rect(759,345,378,89,'#27415c',9,P.gold,2);label(945,382,'请勿踩我的寒武纪',26,P.gold,{align:'center'});label(945,413,'波波的采集区',17,P.white,{align:'center'});for(let i=0;i<33;i++){const x=(i*171)%1280,y=539+(i*53)%173;poly([[x,y],[x+20,y-18],[x+55,y-2],[x+29,y+15]],['#849eaf','#afbdbf','#516e8b'][i%3],P.ink,1.4);}}
  tree(52,399,1.1);glow(1035,122,300,'#ffe6ac22');
 }else if(kind==='warehouse'||kind==='jars'){
  rect(0,65,1280,430,grad(0,65,1280,495,['#101d38','#28456b','#101d38']));for(let c=0;c<5;c++){const x=24+c*261;rect(x,80,13,449,'#080f22');for(let row=0;row<4;row++){const yy=154+row*107;rect(x,yy,245,12,'#5a789a',2);rect(x+5,yy+12,232,3,P.cyan+'55');for(let j=0;j<4;j++){const xx=x+32+j*58;if(kind==='jars')jar(xx,yy-21,.54);else{rect(xx-23,yy-78,46,76,'#a4cfe91a',6,'#8bb5df66',1);shuttle(xx,yy-26,.34);rect(xx-20,yy-18,40,11,'#dbe3df',1);}}}}
  if(kind==='jars'){glow(646,384,350,'#5fd4ff30');poly([[530,0],[754,0],[883,545],[401,545]],'#91ddff0d');oval(645,581,183,49,'#070f24');rect(539,476,212,119,grad(539,476,751,595,['#4b6f9d','#182b4b']),9);oval(645,478,107,29,'#6d9bc0',P.cyan,2);jar(645,416,2.2,'1996.8.25');}else{rect(670,469,397,40,'#4a607d',7,P.ink,3);rect(746,369,214,99,'#0a1227',9,'#597dac',3);label(852,410,'样本 #0001',23,P.cyan,{align:'center'});line([[771,438],[932,438]],P.cyan,3);rect(1131,481,100,161,'#1d5893',13,'#5f99ca',2);label(1180,556,'回收',20,P.white,{align:'center'});}for(const x of [141,640,1141]){rect(x-59,65,118,9,'#d8f4ff',4);glow(x,97,180,'#5fd4ff18');}
 }else if(['gym','young','winter','historic','empty','memory','league'].includes(kind)){
  const dream=kind==='empty'||kind==='memory',stadium=kind==='league',old=kind==='historic';
  if(dream){sky(true);water(350,true);glow(640,292,510,'#5fd4ff25');poly([[235,386],[1045,386],[1280,720],[0,720]],grad(0,386,0,720,['#3c6589','#10213f']),P.cyan+'77',2);for(let i=-9;i<=9;i++)line([[640+i*41,386],[640+i*144,720]],'#5fd4ff26',1);for(let i=0;i<32;i++)feather((i*173)%1280,80+(i*71)%350,.1+i%3*.09,i%2?1:-1,'#d2edff88');}
  else{for(let i=0;i<6;i++){const x=43+i*227;window(x,125,149,237,kind==='winter');rect(x-31,80,16,420,'#182840');poly([[x,129],[x+147,129],[x-12,670],[x-285,670]],old?'#ffd2911e':'#b9e4ff1c');}floor(500,stadium||kind==='winter');for(let i=0;i<5;i++)line([[181+i*214,85],[640,0]],'#8aacca33',3);}
  poly([[384,471],[898,471],[1155,697],[128,697],[384,471]],null,'#f2f8ffcc',3);line([[640,471],[640,697]],'#f2f8ff88',2);net(446);
  if(stadium){rect(349,89,582,196,grad(349,89,931,285,['#315d93','#0d254d']),16,P.cyan,3);label(640,135,'南岸 · 羽场联赛',26,'#bedfff',{align:'center'});label(640,207,'预测胜率',49,P.white,{align:'center'});label(640,257,'球落地之前，谁都不知道。',19,P.gold,{align:'center'});glow(640,204,311,'#5fd4ff1a');}
  else if(!dream){rect(451,73,379,54,old?'#b9824d':'#142d4d',8,old?'#e7b46d':'#597da6',2);label(640,109,old?'1996  /  13 : 4':kind==='young'?'镇一中 · 2018':kind==='winter'?'省体育馆 · 2022':'镇一中 · 周六课',25,old?'#fff0cf':P.white,{align:'center'});rect(1124,443,101,122,'#3b5778',8);for(let i=0;i<6;i++)shuttle(1144+i%3*27,467+Math.floor(i/3)*40,.3);}
  for(const x of [175,1105]){glow(x,83,230,old?'#ffc86c33':'#8bdfff26');poly([[x-18,85],[x+18,85],[x+243,720],[x-237,720]],'#d7edff07');}
 }else if(kind==='classroom'||kind==='locker'){
  window(56,124,226,320,false);poly([[60,130],[280,130],[754,720],[140,720]],'#d9edff17');
  if(kind==='classroom'){rect(367,121,769,299,'#112b49',10,'#a3b3c8',6);poly([[493,351],[699,174],[998,351],[493,351]],null,P.cyan,3);line([[699,174],[699,351]],P.gold,3);label(751,394,'∠ A + ∠ B + ∠ C = 180°',25,P.white,{align:'center'});for(let i=0;i<5;i++){rect(23+i*287,529,223,39,'#a47a59',7,P.ink,3);line([[47+i*287,568],[39+i*287,703]],P.ink,13);}}
  else{for(let i=0;i<6;i++){const x=340+i*153;rect(x,128,139,343,grad(x,128,x+139,471,['#5b7da4','#2c4668']),9,P.ink,3);for(let j=0;j<4;j++)rect(x+26,151+j*11,85,3,'#162e4e');rect(x+111,303,7,32,P.gold,3);}rect(191,549,931,37,'#b3835c',8,P.ink,3);for(const x of [249,1015])line([[x,585],[x,687]],P.ink,15);}
 }else if(kind==='stream'){
  rect(62,117,294,310,grad(0,117,0,427,['#522945','#19223f']),14,'#fc698e',3);label(208,195,'猴哥直播',37,P.white,{align:'center'});label(208,243,'问题不大',23,P.gold,{align:'center'});for(let i=0;i<7;i++)oval(128+i%4*48,297+Math.floor(i/4)*51,14,14,[P.red,P.cyan,P.gold,P.purple][i%4]);
  rect(449,474,741,46,'#384b6a',9,P.ink,4);rect(560,201,468,253,'#080f25',15,'#7e9cc5',3);rect(574,215,440,224,grad(574,215,1014,439,['#24316a','#172645']),8);label(792,272,'在线 7 人',28,P.gold,{align:'center'});label(601,345,'老王包子：稳住',24,P.white);rect(614,392,338,9,P.red,4);rect(765,456,57,18,'#7292b3',4);rect(536,525,380,16,'#13213a',5,P.cyan,1);oval(1110,233,71,71,null,'#d6f7ff',13);glow(1110,233,170,'#5fd4ff30');line([[1110,305],[1080,657]],P.ink,11);
 }else if(kind==='fitness'){
  window(51,115,231,309,false);rect(390,101,772,334,'#152945',12,'#637d9f',4);label(775,154,'鹅湾杯竞猜 · 单位：包',31,P.gold,{align:'center'});for(let i=0;i<5;i++){label(441,207+i*44,['田楚      1 : 1.02','苗苗      1 : 1.1','冉冉      1 : 4','丁丁      1 : 30','猴子      1 : 200'][i],24,i===3?P.red:P.white);line([[425,219+i*44],[1126,219+i*44]],'#6281a840',1);}rect(451,566,422,48,'#284363',22,P.ink,4);for(const x of [493,831])line([[x,614],[x+(x<600?-25:25),703]],P.ink,16);line([[138,511],[138,387],[347,387]],'#8eacca',17);for(let i=0;i<3;i++)rect(172+i*29,344,19,86,'#12213b',6,'#6b88a9',2);
 }else if(kind==='auditorium'){
  rect(211,105,858,264,'#0b1c38',15,P.cyan,3);label(640,175,'南岸 · 读羽系统',35,P.cyan,{align:'center'});label(640,258,'让每一个球，都被看见',45,P.white,{align:'center'});label(640,320,'鹅湾杯 · 羽场联赛',23,P.gold,{align:'center'});for(let i=0;i<4;i++){const x=272+i*242;oval(x,497,84,132,grad(x-80,390,x+80,600,['#d9e9f7','#5b80a6']),P.ink,4);oval(x,478,59,91,'#142f54',P.cyan,3);rect(x-54,614,108,15,'#0e223f',6);glow(x,477,87,'#5fd4ff22');}
 }
 if(kind==='quarry'){
  const stone=(x,y)=>poly([[x-46,y+12],[x-30,y-26],[x+22,y-28],[x+47,y-9],[x+27,y+30],[x-19,y+27]],'#586779','#b6c4ce88',2);
  stone(346,252);line([[313,253],[369,252],[382,241],[381,263],[369,252]],'#d9d5b5',2.3);
  for(let i=0;i<6;i++)line([[323+i*7,244+i%2*2],[331+i*7,252],[322+i*7,262-i%2*3]],'#d9d5b5b9',1.5);
  stone(550,410);path([['M',529,423],['Q',511,389,552,387],['Q',590,389,569,422],['Z']],'#d7be8c','#746c5f',2);
  for(const end of [533,544,554,566])line([[550,422],[end,393]],'#81735a',1.5);
  stone(922,600);path([['M',896,617],['Q',901,579,952,578],['Q',939,608,896,617],['Z']],'#96ab98','#d8dcb3',1.5);
  line([[897,620],[944,584]],'#d8dcb3',1.5);
 }else if(id==='nightmarket'){
  rect(370,474,174,13,'#a27a59',3,P.ink,2);line([[389,487],[389,508]],P.ink,5);line([[525,487],[525,508]],P.ink,5);
  oval(462,468,23,8,'#edc179','#ad7242',2,-.22);
  for(let i=0;i<7;i++)line([[441+i*6,465-i*.45],[446+i*6,471-i*.45]],'#9b5c30',1.4);
  path([['M',214,381],['Q',215,344,236,348],['Q',256,348,255,380]],null,'#bed7e7',4);
  rect(208,369,12,22,'#1e304a',4,'#84b7ce',2);rect(249,369,12,22,'#1e304a',4,'#84b7ce',2);
 }else if(id==='ferry'){
  poly([[205,328],[215,306],[244,304],[258,290],[295,292],[319,307],[331,327]],'#1a2739','#97aabd',2);
  for(const x of [229,306])oval(x,327,10,10,'#131e30','#70869b',2);
  oval(384,488,27,17,null,'#d1bb91',3,-.25);
  for(let i=0;i<5;i++)line([[365+i*9,476],[371+i*8,500]],'#c4a67e',1.3);
  poly([[956,284],[1019,281],[1046,306],[945,306]],'#538671','#b6d6c280',1.5);line([[995,283],[999,306]],'#cce8d488',1.2);
 }else if(id==='bakery-night'){
  oval(397,403,45,13,'#664e40','#e4ba87',2);oval(397,399,31,8,'#d9af83');bun(393,394,.72);
 }else if(kind==='auditorium'){
  poly([[972,581],[1009,579],[1024,616],[983,621]],'#e2d5ac','#9ab3be',2);
  for(let i=0;i<3;i++)line([[978+i*3,592+i*8],[1006+i*2,589+i*8]],'#577489',2);
 }
 a.finish();return {id,name,kind,night,width:1280,height:720,shapes:a.shapes};
}
 const sceneDefs=[['stringing','丁记穿线铺','shop'],['stringing-night','穿线铺门口 · 夜','shop',true],['backroom','听球机 · 后屋','backroom',true],['bakery','王记包子铺','bakery'],['bakery-night','凌晨三点的后厨','bakery',true],['riverbank','江堤下的空地','river'],['riverbank-night','两只球 · 江堤','river',true],['memory-river','回羽场 · 银色江面','memory'],['ferry','鹅湾渡口','ferry'],['ferry-night','江边码头 · 黎明前','ferry',true],['island-memory','回羽场 · 江心洲','island'],['nightmarket','鹅湾夜市','market',true],['townsquare','鹅湾镇','square'],['rooftop','气象站天台','roof'],['rooftop-rain','8 月 12 日 · 阴','roof',true],['quarry','江边采石场','quarry'],['goosefarm','刘家鹅场','farm'],['streamroom','飞鹅网吧二楼','stream'],['fitness','果然健身','fitness'],['warehouse','蓝色回收桶的终点','warehouse'],['jarroom','南岸 · 罐子屋','jars'],['auditorium','镇文化礼堂','auditorium'],['league','南岸共享羽场','league'],['oldgym','镇一中老体育馆','gym'],['younggym','回羽场 · 2018','young'],['winter2022','回羽场 · 2022.12.18','winter'],['historic1996','回羽场 · 1996.8.25','historic'],['classroom','暑假的空教室','classroom'],['locker','选手休息室','locker'],['emptyfield','空场 · 没有记忆','empty'],['memory-stars','回羽场 · 星星不落','memory']];
Y.SCENES=Y.SCENES||{};
for(const [id,name,kind,night=false] of sceneDefs){
 defineArt(ART,id,()=>makeScene(id,name,kind,night));
 Y.SCENES[id]={name,kind,night,bake(g,w,h){Y.paintStoryArt(g,ART[id],0,0,w,h);}};
}
function makeCG(id,name,bg,draw){
 defineArt(CG,id,()=>{
  const a=sheet(id,name),scene=ART[bg];
  a.shapes.push(...scene.shapes);draw(a);a.finish();
  return {id,name,kind:scene.kind,width:1280,height:720,shapes:a.shapes};
 });
}
makeCG('cg-entry','第一次进羽','memory-river',a=>{a.glow(620,342,440,'#5fd4ff48');for(let i=0;i<3;i++)a.oval(689,356,256+i*53,190+i*37,null,['#5fd4ff55','#99ebff33','#b59cff22'][i],3,-.3);a.actor('dingding',470,690,290,'surprise',1);a.path([['M',485,456],['Q',682,235,867,280]],null,'#5fd4ff33',28);a.path([['M',485,456],['Q',682,235,867,280]],null,P.cyan,9);a.racket(889,268,1.8,P.cyan);for(let i=0;i<25;i++)a.feather(63+i*49,124+(i*97)%385,.15+i%3*.14,i%2?1:-1);a.label(971,167,'进 羽',73,P.white,{align:'center'});a.label(973,207,'第一次，听见球的记忆',21,P.cyan,{align:'center'});});
makeCG('cg-thought','这不是 bug，这是你','backroom',a=>{a.actor('dingding',419,714,272,'shy',1,{hideRacket:true});a.actor('ruibao',965,716,281,'cheer',-1,{hideRacket:true});a.rect(339,100,421,75,'#102444ee',20,P.cyan,2);a.label(549,150,'冉冉在看',35,P.white,{align:'center'});a.poly([[474,175],[504,175],[478,202]],'#102444ee',P.cyan,1);a.label(1065,243,'哈哈哈！',29,P.gold,{align:'center'});});
makeCG('cg-return','师弟','stringing-night',a=>{a.poly([[453,563],[547,406],[963,394],[1090,507],[1238,541],[1238,679],[412,679]],a.grad(0,395,0,679,['#3e5275','#111c32']),P.ink,5);a.poly([[583,421],[943,413],[1034,503],[532,503]],a.grad(530,420,1040,500,['#7297bd','#243956']),P.ink,3);for(const x of [538,1114]){a.oval(x,653,55,55,P.ink);a.oval(x,653,31,31,'#5f7897',P.white,2);}a.poly([[429,554],[0,465],[0,689],[429,601]],'#a5d9ff18');a.actor('tianchu',830,706,306,'smile',-1,{hideRacket:true});for(let i=0;i<22;i++)a.feather((i*157)%1280,508+(i*31)%189,.15+i%2*.09,i%2?1:-1);});
makeCG('cg-no-shadow','那时候他还没有影子','island-memory',a=>{a.glow(829,323,324,'#ffcf4a26');a.actor('tianchu',829,684,286,'smile',-1,{young:true,noShadow:true});a.label(132,151,'2021.10.3',28,P.white);a.label(132,191,'那时候，他还没有影子。',25,'#d9eaff');});
makeCG('cg-drawer','不读，和不敢读','backroom',a=>{a.rect(114,161,1054,485,a.grad(0,161,0,646,['#6c5260','#302b40']),24,P.ink,9);a.rect(149,196,984,408,a.grad(0,196,0,604,['#1b243e','#41405a']),13,'#a18c8e',3);a.glow(430,365,210,'#ffcf4a18');a.glow(862,365,210,'#5fd4ff1a');a.shuttle(429,442,2.8);a.shuttle(852,442,2.8);a.rect(267,486,330,61,'#1b2b49',13,P.gold,1);a.rect(690,486,330,61,'#1b2b49',13,P.cyan,1);a.label(432,526,'冉冉 6.26 · 不读',25,P.gold,{align:'center'});a.label(855,526,'2022.12.18 · 不敢读',25,P.cyan,{align:'center'});a.rect(489,635,303,25,'#9aa5b7',10);});
makeCG('cg-hand','师弟，你接住了','younggym',a=>{a.glow(570,325,410,'#ffcf4a35');a.actor('dingding',465,690,215,'surprise',1,{young:true,hideRacket:true,hand:[550,420]});a.actor('tianchu',675,687,268,'smile',-1,{young:true,hideRacket:true,hand:[550,420]});a.racket(300,583,.7,P.red);a.label(970,197,'接 住 了',43,P.white,{align:'center'});a.label(970,240,'那年夏天，他伸出一只手。',20,'#d5e9ff',{align:'center'});});
makeCG('cg-meteor','今天看不见的星星','memory-stars',a=>{a.glow(933,167,191,'#ffcf4a33');a.oval(933,167,88,88,'#ffe69b');a.oval(972,132,83,83,'#162b4c');a.path([['M',238,465],['Q',718,-3,1146,152]],null,'#5fd4ff22',30);a.path([['M',238,465],['Q',718,-3,1146,152]],null,P.cyan,5);a.path([['M',262,477],['Q',728,27,1134,166]],null,'#fff7cc',2);a.actor('xiaohong',413,714,219,'think',1);a.actor('xingxing',751,715,230,'smile',-1);for(let i=0;i<55;i++)a.oval((i*173)%1280,(i*59)%360,1+i%2,1+i%2,P.white);});
makeCG('cg-flour','凌晨三点，三个大男生','bakery-night',a=>{a.glow(640,360,400,'#ffc36b35');a.actor('dingding',424,702,239,'tired',1,{hideRacket:true,hand:[495,434]});a.actor('ruibao',673,706,267,'tired',-1,{hideRacket:true,hand:[599,437]});a.actor('houzi',909,703,234,'tired',-1,{hideRacket:true,hand:[835,438]});a.basket(551,447,.65);a.bun(534,429,.47);a.bun(563,429,.48);a.basket(817,451,.6);a.bun(817,431,.52);for(const [x,y]of [[457,328],[648,282],[878,335]]){a.oval(x,y,8,4,'#fff9ddbb',null,1,-.35);a.oval(x-9,y+10,3,3,'#fff9dd99');}for(let i=0;i<40;i++)a.oval(363+(i*61)%587,365+(i*47)%281,1+i%2,1+i%2,'#f5f7fc66');a.rect(1018,203,134,57,'#10203cdd',10,P.gold,1);a.label(1085,242,'03:00',31,P.gold,{align:'center'});});
makeCG('cg-break','别断','winter2022',a=>{a.rect(0,0,1280,720,'#090f2a88');a.glow(718,282,333,'#ff5d6c33');a.actor('tianchu',288,728,253,'surprise',1,{hideRacket:true,young:true});a.racket(757,292,3.1,P.white,true);for(let i=0;i<22;i++){const t=i*T/22;a.path([['M',757,292],['Q',757+Math.cos(t)*125,292+Math.sin(t)*155,757+Math.cos(t)*315,292+Math.sin(t)*269]],null,i%3?P.white:P.red,1+i%2);}a.shuttle(1067,511,1.23);a.label(137,155,'别 断',66,P.white);a.label(140,195,'……就这一拍。',24,'#c2cce0');});
makeCG('cg-ribbon','球落地之前','league',a=>{a.actor('dingding',319,722,248,'focus',1);a.path([['M',378,487],['Q',579,305,842,325]],null,P.ink,17);a.path([['M',378,487],['Q',579,305,842,325]],null,P.cyan,10);a.racket(870,294,1.65,P.cyan);a.shuttle(882,296,.95);a.path([['M',410,454],['Q',542,333,699,421],['Q',805,474,885,409]],null,'#ff5d9b44',28);a.path([['M',410,454],['Q',542,333,699,421],['Q',805,474,885,409]],null,'#ff73ae',9);a.bow(907,412,.8);a.glow(905,391,145,'#ff73ae33');});
makeCG('cg-jar','三十年，一起打开','jarroom',a=>{a.rect(0,0,1280,720,'#080e2466');a.glow(640,329,310,'#ffcf4a28');a.jar(640,518,3.6,'1996.8.25');a.path([['M',124,531],['Q',306,315,524,251],['L',640,252],['Q',672,271,621,287],['L',555,296],['Q',416,466,256,619]],'#d5a87e',P.ink,4);a.path([['M',1168,518],['Q',982,308,768,250],['L',673,251],['Q',647,268,689,287],['L',754,299],['Q',879,456,1038,610]],'#f0c9a2',P.ink,4);for(let i=0;i<5;i++){a.line([[380+i*23,401-i*17],[427+i*23,395-i*17]],'#926a55',2);a.line([[916-i*24,405-i*17],[867-i*24,397-i*17]],'#bc8d6d',2);}a.label(641,108,'三十年，一起打开。',38,P.white,{align:'center'});});
makeCG('cg-last','离地一指','oldgym',a=>{a.rect(0,0,1280,720,'#08132966');a.glow(794,516,278,'#ffcf4a26');a.oval(785,652,159,14,'#04091988');a.shuttle(785,603,2.8);a.line([[631,668],[937,668]],'#b8dcff88',2);a.label(640,171,'球落地之前，谁都不知道。',43,P.white,{align:'center'});a.rect(556,208,168,4,P.gold,2);});
Y.STORY_ART=ART;Y.STORY_CGS=CG;Y.STORY_PALETTE=P;
Y.loadStoryCG=id=>Promise.all((CG[id]?.shapes||[]).filter(s=>s.type==='actor').map(s=>Y.CharacterSprites?.load(s.id,s.hand?['rig']:['portrait','expression','idle'])));
const gooseActor=sheet('goose-actor','大将军');
gooseActor.goose(0,0,1);
Y.paintStoryGoose=(g,x,y,k)=>Y.paintStoryArt(g,gooseActor,x,y,k*1280,k*720);
function posedActor(g,s){
 const look={...Y.lookOf(s.id)};
 if(s.young){look.age=false;look.hairC='#18243d';look.hairHi='#354d6f';}
 if(!s.noShadow){g.fillStyle='#060d2444';g.beginPath();g.ellipse(s.x,s.y+4,s.k*.35,s.k*.055,0,0,T);g.fill();}
 g.save();g.translate(s.x,s.y);g.scale(s.face*s.k,-s.k);
 const player={idx:0,dir:1,vx:0,vy:0,onGround:true,swing:null,runPhase:0,land:0,x:0,y:0};
 const options={time:1,mood:s.mood,hideRacket:!!s.hideRacket,f:s.face,spring:[0,0],gazeX:1,gazeY:0};
 if(s.hand){
  const pose=Y.charPose(player,1,options),dx=(s.hand[0]-s.x)/(s.face*s.k)-pose.S[0],dy=(s.y-s.hand[1])/s.k-pose.S[1];
  const r=Math.min(.555,Math.max(.025,Math.hypot(dx,dy))),angle=Math.atan2(dy,dx),bend=Math.acos(Math.max(-1,Math.min(1,(.29*.29+r*r-.27*.27)/(2*.29*r))));
  pose.E=[pose.S[0]+Math.cos(angle-bend)*.29,pose.S[1]+Math.sin(angle-bend)*.29];
  pose.W=[pose.S[0]+Math.cos(angle)*r,pose.S[1]+Math.sin(angle)*r];options.pose=pose;
 }
 Y.drawCharacter(g,player,look,options);g.restore();
}
Y.paintStoryCGActor=function(g,s){
 const sprites=Y.CharacterSprites;
 if(!sprites?.info(s.id))return posedActor(g,s);
 if(s.hand){if(sprites.image(s.id,'rig'))posedActor(g,s);return;}
 const h=s.k*1.86;
 g.save();g.translate(s.x,s.y);
 const gesture={surprise:'startle',think:'bow',shy:'bow',cheer:'laugh',tired:'bow',focus:'brace'}[s.mood]||'still';
 sprites.figure(g,s.id,-h/2,-h,h,h,0,undefined,{gesture,age:.5,facing:s.face,fixed:true,quiet:true,noShadow:s.noShadow});
 g.restore();
};
Y.paintStoryArt=function(g,art,x=0,y=0,w=1280,h=720,drawActor=posedActor){
 if(typeof art==='string')art=ART[art]||CG[art];if(!art)return;g.save();g.translate(x,y);g.scale(w/1280,h/720);
 const paint=c=>{if(!c||typeof c==='string')return c||'transparent';const v=c.kind==='radial'?g.createRadialGradient(...c.v):g.createLinearGradient(...c.v);c.stops.forEach(([at,col])=>v.addColorStop(at,col));return v;};
 for(const s of art.shapes){
  if(s.type==='actor'){drawActor(g,s);continue;}
  g.fillStyle=paint(s.fill);g.strokeStyle=paint(s.stroke);g.lineWidth=s.width||1;g.lineJoin='round';g.lineCap='round';g.beginPath();
  if(s.type==='rect'){if(s.rx&&Y.rr)Y.rr(g,s.x,s.y,s.w,s.h,s.rx);else g.rect(s.x,s.y,s.w,s.h);}
  else if(s.type==='ellipse')g.ellipse(s.x,s.y,s.rx,s.ry,s.rotate||0,0,T);
  else if(s.type==='poly'){s.points.forEach(([px,py],i)=>i?g.lineTo(px,py):g.moveTo(px,py));if(s.fill)g.closePath();}
  else if(s.type==='path'){for(const [op,...v]of s.ops){if(op==='M')g.moveTo(...v);else if(op==='L')g.lineTo(...v);else if(op==='Q')g.quadraticCurveTo(...v);else if(op==='C')g.bezierCurveTo(...v);else if(op==='Z')g.closePath();}}
  else{g.font=Y.canvasFont(s.size, s.weight||700, '"PingFang SC","Microsoft YaHei",sans-serif');g.textAlign=s.align||'left';g.textBaseline='alphabetic';g.fillText(s.text,s.x,s.y);continue;}
  if(s.fill)g.fill();if(s.stroke)g.stroke();
 }g.restore();
};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
