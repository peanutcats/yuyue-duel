'use strict';
// Each space-delimited phrase is one bar. Scale degrees 1..9 A B C D E,
// v/w/x below the tonic. Dashes sustain, dots rest. A bar's grid can
// change from eighths to triplets to sixteenths without quantising the rest.
// The form orders four-bar phrases: i intro, a/b statement, c/d contrasting
// melody, x solo break, r/z varied reprise. Bass and picking use chord tones.
module.exports={
  menu:{
    scene:'主大厅',color:'电钢琴切分，副歌由铜管接过上行的招呼声。',form:'iabcdxrz',
    band:['rhodes','horn','guitar','electric'],swing:.035,space:.48,
    harmony:'1M 5s 6m 3m 4M 3m 2m 57 4M 5 3m 6m 2m 5s 16 57',
    tune:'3-5.6-53 2--.5-32 1-3.5--6 7-5--.32 6--5.321 5-3.2--1 2-4-6-89 7--52--. 8-68A--9 7-.5.567 9--75-32 3---1.35 6-42.46- 5-2-5--7 8-53.23- 2---.x12',
    bass:'0--.2.30..2-0..2',comp:'..x...x..x....x.',pick:'0..2.31.',
    drums:{kick:'X.....x.X..x....',snare:'....X.......X...',hat:'x.x.X.x.x.x.X.xo',tamb:'......x.......x.'}
  },
  practice:{
    scene:'训练场与课堂',color:'刷鼓和行走低音，颤音琴在弱拍留下答句。',form:'iabcrz',
    band:['vibes','piano','rhodes','upright'],swing:.135,space:.28,
    harmony:'16 6m 2m 57 3m 67 2m 57 4M 47 3m 6m 2m 57 16 57',
    tune:'.35-6.5. 3--1.w1. 2-4.65-4 2---.x.2 3.57-.53 6-.3-.1. 4-2.6--4 5-.2.x.. 6.8-6.45 8---.65. 7.5-3.2. 1--.w.1. 2--46.42 7-5.2..x 1----.35 2--.5.x.',
    bass:'0-1-2-3-',comp:'...x..x.',pick:'.2..3.1.',
    drums:{soft:'x.......',brush:'..X...X.',ride:'X..xX.xx',pedal:'..x...x.'}
  },
  arena:{
    scene:'星光体育馆',color:'铜管短句与断奏吉他交替，底鼓紧跟反拍贝斯。',form:'abicdxrz',
    band:['horn','reed','mute','electric'],swing:.02,space:.43,
    harmony:'17 4 7 4 17 6m 7 5s 4 7 17 17 6m 4 7 5s',
    tune:'1.1-3.5. 6--.4.31 7-57.4-2 4---1..x 1.35.785 6.3---.1 7.7-98.7 5--.2.5. 8---6456 7-.4-2.4 3.1-5--7 8-7.5.3. 6.8-A98. 6-4.3.1. 2.4-7.89 5--.5.x.',
    bass:'0.0..32.0..1..2.',comp:'...x..x...xx..x.',pick:'2.1.32.1',
    drums:{kick:'X..x..x.X.x...x.',fat:'....X..o....X...',hat:'XxxxX.xxXxxxX.x.',clap:'............x...'}
  },
  sunset:{
    scene:'落日天台',color:'尼龙弦吉他弹波萨诺瓦，长笛从弱起进入。',form:'iabxcdaz',
    band:['nylon','flute','nylon','upright'],swing:.014,space:.46,
    harmony:'1M 1M 2m 57 3m 67 2m 57 4M 47 3m 6m 2m 57 1M 57',
    tune:'..35-6-5 3--.2-1. 2.46--42 7--5.2-- 3.7-5.32 6---.31. 4.62-4-2 5--.x-.. 68-A9-86 8--.6-5. 7.59--75 3--1.356 4-6.8-64 2--5--7. 8-5.3--2 2---..x1',
    bass:'0--2..2-0--2..2-',comp:'x..x..x...x..x..',pick:'.2.1.3.2',
    drums:{cajon:'X..oX..x',rim:'x..x..x...x..x..',shaker:'xXxXxXxX',bongo:'.....x..'}
  },
  neon:{
    scene:'夏夜羽球场',color:'玻璃拨弦在左右声道接力，四拍底鼓托住夜场低音。',form:'iabcdxrz',
    band:['prism','pulse','rhodes','sub'],swing:0,space:.65,
    harmony:'1m 1m 4 7M 1m 3M 4 5m 6h 7M 1m 3M 4 4 7M 5m',
    tune:'.58.7.5. 3--.2-35 6.8.9-86 7--5.42- .38.A.98 7--.5.37 6-46.8-9 5---2... 6--.8-69 7-9-B--9 A-8.7.53 5---.357 8.6-4-6. 9-86.4-- 7.9.7-42 5-2-x---',
    bass:'..0...02..0...32',comp:'..x...x...x...x.',pick:'0.213.21',
    drums:{club:'X...X...X...X...',snap:'....x.......x...',tick:'..X...X...X..xXx',open:'......x.......x.'}
  },
  bamboo:{
    scene:'竹影溪谷',color:'木琴五声动机、筝的轮指和笛声相互应答。',form:'iabcdxrz',
    band:['marimba','flute','koto','cello'],swing:.024,space:.72,
    harmony:'1a 6m 2s 5s 1a 6m 4a 5s 6m 5s 4a 1a 2s 6m 5s 1a',
    tune:'1.235-32 1--.w-1. 2.56-5.2 5--.2... 3-58.9-8 6--5.321 6.81-2.1 2--.5... 6---.568 9--8-5-- 6-5.321- 5---...3 2-56.89- 8--6.5-3 5.2-1w.2 1----...',
    bass:'0---.2..',comp:'x.....x.',pick:'0.212.13',
    drums:{frame:'X.......x.....o.',clave:'....o..x....x...',shaker:'..xx..x.'}
  },
  harbor:{
    scene:'蓝湾码头',color:'钢鼓跳音、反拍扫弦与高低手鼓组成海岛舞步。',form:'abicdxrz',
    band:['pan','marimba','guitar','upright'],swing:.028,space:.34,
    harmony:'1 4 1 57 6m 2m 57 16 4 4 3m 6m 2m 57 1 57',
    tune:'5.35.8-5 6-4.1.46 5.35.8A8 7-5-2.3. 6.8.3-16 4.246-42 5.72.97. 8--.53.. A-86.4-6 8--6.456 7.59.735 6--3.1.3 4.62.864 7-92.5-7 8.5.3-1. 2--.5.x.',
    bass:'0..2..0...2.0.2.',comp:'..x...x...x...x.',pick:'.10.2.31',
    drums:{soft:'X.....x...X...o.',clave:'X..x..x...x.x...',conga:'...x...x..x...x.',bongo:'..o..x.o',shaker:'XxxxXxxxXxxxXxxx'}
  },
  aurora:{
    scene:'极光雪境',color:'长音合成弦乐悬在竖琴上方，玻璃泛音缓慢移动。',form:'iacbxz',
    band:['bow','prism','harp','sub'],swing:0,space:1.24,
    harmony:'1M 2 1M 5M 6m 2 5M 1M 3m 2 1M 5M 6m 2 5M 1M',
    tune:'3------- 4--6---- 5---.3-- 2-----.. 8----7-- 6---.4-- 5---2--- 3-----.. 7---9--- A---9-6- 8------- 7---5-.. 6---3--- 4-----6- 5---2--- 1-------',
    bass:'0-------',comp:'x.......',pick:'0..2.3.1',drums:{ride:'x.......'}
  },
  clutch:{
    scene:'关键分',color:'小调弦乐按三、三、二分组，低鼓在句末突然让拍。',form:'abcdxz',
    band:['strings','horn','cello','sub'],swing:0,space:.32,
    harmony:'1m 6M 3 5D 1m 4m 6 5D 4m 6 1m 7 4m 3 6 5D',
    tune:'1.15.8.5 6-63.1.3 5.57.A75 2---5... 1.35.85. 4.68.B86 6-8.A.98 5--2.5.. 4--68-B8 A-86--.3 8-53.1.5 7.42--.2 4.68.9B8 A--7.53. 6.36.8A8 5---...5',
    bass:'0..0..2.0..0..2.',comp:'x..x..x.x..x..x.',pick:'02010201',
    drums:{deep:'X.....x.X...x...',tom:'...o..x....o..x.',snare:'....x.......X..o',tick:'x.x.x.x.x.x.xxx.'}
  },
  victory:{
    scene:'获胜与通关',color:'铜管和声抬起主旋律，军鼓滚奏后由钢琴接句。',form:'abcrz',
    band:['horn','piano','guitar','electric'],swing:.022,space:.66,
    harmony:'1 4 6m 5 1 3m 4 57 6m 4 1 5 2m 3m 4 5',
    tune:'1.35.8-- 6-8-A--8 8.6.3-56 7--9-5.. 8.88A-98 7.5.39-- 8-6.4-68 9---5... 6.8-A--6 8-46.8-- 5.8.A-35 7-9.5--- 4--6.2-- 5--7.3-- 6--8.4-- 7--9.5--',
    bass:'0-2.3.2.',comp:'x..x..x.x...x.x.',pick:'01232123',
    drums:{kick:'X...x.X.',snare:'....X..o....X.xx',clap:'..x...x.',tamb:'x.X.x.X.'}
  },
  defeat:{
    scene:'失利',color:'三拍子钢琴和低弦轮流说完下行短句，末段转向关系大调。',form:'abxcdr',
    band:['felt','bow','piano','cello'],swing:.014,space:.91,
    harmony:'1m 7 6M 3 4m 1m 2h 5D 3 7 1m 6M 4m 3 5D 1m',
    tune:'5--3-2 4-2--. 3--1-w x----. 4-6-5- 3---1. 2--4-2 x---.. 7-5-3- 4---2. 1-3-5- 6----. 8-64-- 7-53-- 2---5- 1-----',
    bass:'0---2.',comp:'..x.x.',pick:'0.2.1.',drums:{}
  },
  pause:{
    scene:'暂停',color:'竖琴留出大段休止，低音每两小节才移动一次。',form:'axcz',
    band:['harp','vibes','felt','upright'],swing:0,space:1.16,
    harmony:'1M 1M 4M 4M 2m 2m 5s 57 6m 6m 3m 3m 4M 2m 5s 57',
    tune:'..3--5.. 7------- ....6-4. 3-----.. .2-46--- ........ 5---2--- x------- 1---3-.. 6-----.. .5--7--- 3-----.. 6---4--- ...2--4. 5------- ..2-....',
    bass:'0-------',comp:'...x....',pick:'0...2...',drums:{}
  },
  rally:{
    scene:'十拍以上长回合',color:'左右声道互抛短句，快速碎拍在第四小节换脚。',form:'abcarz',
    band:['pulse','marimba','mute','electric'],swing:.016,space:.26,
    harmony:'1m 4 1m 7 3M 4 5m 7 6h 7 1m 4 3M 2m 4 7',
    tune:'1.3..51.8.53..5. 6.48.6.4 3.1.5.78 7--42... 5.7..A7.5.3..53. 4.64.86. 5.792-5. 7..42.x. .68.9.86 7.9.B9.7 8.5.38.5 6---.4.8 A.75.35. 9.64.24. 6.8.94.6 7..2.4..',
    bass:'0.0..2.30..20.3.',comp:'...x...x..x..x..',pick:'0.21.23.',
    drums:{kick:'X..x......X..x..',snare:'....X..o.o..X..o',hat:'X.x.xXx.X.x.xXxx',open:'......x.......x.'}
  },
  'story-day':{
    scene:'鹅湾日间',color:'六八拍的指弹吉他像渡船轻摆，口风琴从句尾接进来。',form:'iabxcdaz',
    band:['nylon','melodica','harp','cello'],swing:0,space:.56,
    harmony:'1 5 6m 4 1 2m 5s 5 4 1 3m 6m 2m 1 4 5',
    tune:'3--2-1 x-2-5- 3--1-w 1---.. 5-3-12 4-2--. 2-5-6- 5---.. 6--4-1 3-5--3 2--3-5 6---.5 4-62-- 3--1-3 4-6-8- 7---..',
    bass:'0--2--',comp:'...x..',pick:'021321',drums:{cajon:'X..o..',shaker:'.ox.ox',brush:'...x..'}
  },
  'story-night':{
    scene:'夜晚与回忆',color:'弱音钢琴把旋律放在低音区，玻璃泛音在长休止里回应。',form:'iaxcdr',
    band:['felt','prism','harp','bow'],swing:0,space:1.06,
    harmony:'1m 6M 4m 5s 3 7 4m 5D 6M 3 7 1m 4m 6M 5s 5D',
    tune:'..5-3--2 1---w-.. .1--4-6- 5-----.. 3-5---7- 4---2-.. 4--1w--- v------- 8----A-- 7---5--- .4-2.4-- 3------- 1--4--6. 3----1-- 2---5--- ....2---',
    bass:'0-------',comp:'x.......',pick:'0..2..1.',drums:{}
  },
  prep:{
    scene:'自由对战与赛前准备',color:'闷音吉他交错扫弦，鼓手在每句开头留出半拍。',form:'abcxrz',
    band:['guitar','organ','mute','electric'],swing:.018,space:.31,
    harmony:'1m 3 7 4m 6 3 4m 5D 4m 6 1m 7 6 7 1m 5D',
    tune:'..15.35. 7--.5-37 4-7.9-7. 6--4.21. 3.61.3.6 5-7.3-5. 6.8.B86. 5--2..5. 4--68.6. 3-68.A-- 8.5-3.15 4--.2-47 6-86.3-- 7-97.42. 8.5.13.5 2--.5...',
    bass:'0.00..2.0..30.2.',comp:'x.xx..x.x.xx..x.',pick:'0.02.102',
    drums:{kick:'..X...x.X..x..x.',fat:'....X.......X...',hat:'x.X.x.X.',ride:'......o.'}
  },
  team:{
    scene:'选角与器械库',color:'簧片电琴压在拍后，短促贝斯和闷音吉他交错。',form:'iabcrz',
    band:['reed','vibes','rhodes','electric'],swing:.078,space:.39,
    harmony:'1m 4 1m 4 3M 6h 2m 5m 7M 4 1m 1m 3M 4 5m 7M',
    tune:'..3.5-73 .6--.4.2 3---..15 6.46--.. 7-.5.3.7 6--.18-. 4-26.42. 5-----.. 9.7.4-2. 6-8.94-- ..8.75.3 5--3.1.. 7--5.357 6.4-8--6 5---.792 7---.4.2',
    bass:'0--..2.30.0..1..',comp:'...x...x....x..x',pick:'..21.30.',
    drums:{soft:'X....x...X.x....',rim:'....X.......X...',pedal:'..x...x...x.x..x',shaker:'...o..o.'}
  },
  online:{
    scene:'联机、约战与匹配',color:'两个声部像呼叫与应答，鼓组采用错开的双步节奏。',form:'iacbrz',
    band:['kalimba','prism','rhodes','sub'],swing:.065,space:.74,
    harmony:'4M 3m 6m 5s 2m 5 1M 1M 6m 4M 3m 5s 2m 4M 1M 5',
    tune:'6.8.6... ..7.5.3. 8--6..31 2--5.... 4.6.4... ..5.79.7 8-53..2. 3---1... A..8.6.3 .4-68... 7..5.3.5 2---..5. 6-4.2.4. 8-6.4.6. 5-3.1... .2--.5..',
    bass:'0--..02...3..2..',comp:'..x....x..x...x.',pick:'..2...3.',
    drums:{club:'X.....x...x....o',snap:'....X.......X...',tick:'.xX..xX..xX...X.',shaker:'...x...o...x...o'}
  },
  tournament:{
    scene:'锦标赛与奖杯陈列',color:'六八拍行进鼓开场，圆号与弦乐轮流带队。',form:'iabcdxrz',
    band:['horn','strings','cello','bow'],swing:0,space:.83,
    harmony:'1m 6 3 7 4m 1m 6 5D 3 7 1m 6 4m 3 7 5D',
    tune:'1-35-- 6--3-1 5-7A-7 4----2 4-68-- 5--3-1 6--8-6 5---.. 7-5A-7 9--7-4 8-53-- 6---3- 4--68- 7--A-7 9-74-- 5---5.',
    bass:'0--2--',comp:'x.xx.x',pick:'012012',
    drums:{deep:'X.....x.....',snare:'...o..X..o.x',high:'.....o...x..',ride:'X..x..'}
  },
  trial:{
    scene:'羽冠试炼与构筑',color:'框鼓、低嗵鼓围住连续拨弦，笛声从鼓点之间穿过。',form:'abxcaz',
    band:['koto','flute','cello','bow'],swing:.012,space:.76,
    harmony:'1m 7s 4s 1m 6M 4m 7s 1m 4m 6M 7s 1m 4m 7s 6M 5s',
    tune:'1.31.5.8 7--5.4.1 4.58.54. 3-1..v.1 3.63.18. 4-8.B-8. 7.54.17. 8---5... 4--58-B8 A--8.63. 7--54-1. 3--1--.. 4.18.54. 7.1.54.7 8-63.18. 5---.1.v',
    bass:'0---2.0.',comp:'x...x.x...x.x...',pick:'02010232',
    drums:{frame:'X..x..x...X..x..',tom:'X.......x..x..x.',stick:'....o..X....x...',shaker:'.x...x.x'}
  },
  map:{
    scene:'故事地图与手记',color:'三拍子八音盒与弦乐拨奏，翻页时保留同一条旋律。',form:'abxcdr',
    band:['box','harp','cello','cello'],swing:.022,space:.88,
    harmony:'1M 3m 4M 57 2m 6m 4M 57 6m 3m 2m 57 4M 3m 2m 5s',
    tune:'5-3-2- 3---5. 6-4-1- 2---.. 4-26-- 3---1- 6--5-4 2---.. 8-6-3- 5---7- 6-42-- 5---.7 8-6-4- 7-5-3- 6--4-2 5-----',
    bass:'0---2.',comp:'..x.x.',pick:'0.21.2',drums:{}
  },
};
