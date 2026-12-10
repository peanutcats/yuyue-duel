'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {YY:Y}=require('../server/rooms');const{loadGame}=require('./wechat-test-harness');
function net(){
 const channels=[],peers=[];
 class Channel{constructor(name){this.name=name;channels.push(this);}postMessage(){}close(){this.closed=true;}}
 class Peer{constructor(){this.events={};peers.push(this);}on(k,f){this.events[k]=f;}destroy(){this.destroyed=true;}connect(){return connection();}}
 function connection(){return{open:false,events:{},on(k,f){this.events[k]=f;},close(){this.closed=true;this.events.close?.();},send(){}};}
 const g={YY:{...Y},Peer},ctx=vm.createContext({window:g,location:{search:'',protocol:'file:'},performance,setTimeout,clearTimeout,setInterval,clearInterval,BroadcastChannel:Channel,navigator:{userAgent:''}});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/net.js'),'utf8'),ctx);
 return{N:g.YY.Net,G:g,channels,peers,connection};
}
test('disabling skills in a newer snapshot clears prior modifiers, devices, counters and clothing',()=>{
 const m=new Y.Match({skills:[Y.skillSet('dong'),Y.skillSet('guoge')]}),p=m.players[0];m.phase='rally';p.energy=100;m.useSkill(p,0);m.shuttle.nf={fast:1.4};m.shuttle.gold={o:1};
 const old=JSON.parse(JSON.stringify(Y.skPack(m))),view={shuttle:{},players:[{},{}]};Y.skUnpack(view,null,old,1);assert.ok(view.players[0].cnt.club);assert.ok(view.players[1].market);
 Y.skUnpack(view,old,0,1);assert.equal(view.shuttle.nf,null);assert.equal(view.shuttle.gold,null);assert.equal(view.players[1].market,null);assert.equal(view.players[0].kit,null);assert.deepEqual(view.players[0].cnt,{});assert.deepEqual(view.ents,[]);
});
test('legacy saves discard inherited object names and retain real roles, progression and loadouts',()=>{
 const storage=new Map([['yuyue.sixteen.profile',JSON.stringify({v:6,chars:['constructor','__proto__','toString','dingding'],gear:['constructor','r_basic'],sel:{char:'constructor'},loadouts:{constructor:{racket:'r_heavy'}},kits:{constructor:['liubai']},stages:{'0-1':2}})]]);
 const h=loadGame({storage});try{const U=h.YY;assert.equal(U.Profile.sel.char,'dingding');assert.ok(!U.Profile.d.chars.includes('constructor'));assert.equal(U.char('__proto__').id,'lingfeng');assert.equal(U.char('toString').id,'lingfeng');assert.equal(U.gear('constructor'),undefined);assert.equal(U.Profile.stars('0-1'),2);}finally{h.app.destroy();}
});
test('closing a lobby while script or ICE loading is pending prevents a late peer from creating a ghost room',async()=>{
 for(const phase of ['load','getIce'])for(const action of ['host','join']){
  const{N,peers}=net();let release;N.load=async()=>{};N.getIce=async()=>[];N[phase]=()=>new Promise(resolve=>release=resolve);
  const pending=action==='host'?N.host():N.join('ABCD');await new Promise(setImmediate);N.close();release();await assert.rejects(pending,e=>e.cancelled===true);assert.equal(peers.length,0);assert.equal(N.conn,null);assert.equal(N.role,null);
 }
});
test('pending loopback listeners close even before handshake and late hello messages cannot re-open them',async()=>{
 const{N,G,channels}=net();G.YY.NET_CONFIG.loopback=true;let opened=0;N.onOpen=()=>opened++;
 await N.host();const host=channels[0];assert.equal(N.conn.open,false);N.close();assert.equal(host.closed,true);host.onmessage({data:{from:'guest',hello:1}});assert.equal(opened,0);assert.equal(N.conn,null);
 const join=N.join('ABCD');const guest=channels[1];N.close();await assert.rejects(join,e=>e.cancelled===true);assert.equal(guest.closed,true);guest.onmessage({data:{from:'host',hello:1}});assert.equal(N.conn,null);
});
test('retired data channels cannot close or inject messages into a newer connection',()=>{
 const{N,connection}=net(),old=connection(),current=connection();let messages=0,closed=0;N.onMsg=()=>messages++;N.onClose=()=>closed++;
 N.bind(old);N.bind(current);old.events.data({t:'bye'});old.events.close();old.events.open();assert.equal(N.conn,current);assert.equal(messages,0);assert.equal(closed,0);
 current.events.data({t:'st'});assert.equal(messages,1);N.close();assert.equal(closed,0);
});
test('cancelling a PeerJS handshake settles its promise and ignores old signalling callbacks',async()=>{
 const{N,peers}=net();N.load=async()=>{};N.getIce=async()=>[];const pending=N.join('ABCD');await new Promise(setImmediate);const peer=peers[0];assert.ok(peer);
 N.close();await assert.rejects(pending,e=>e.cancelled===true);peer.events.open();assert.equal(N.conn,null);assert.equal(peer.destroyed,true);
});
