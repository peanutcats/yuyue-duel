'use strict';
const {mkdirSync}=require('node:fs');
const {dirname,resolve}=require('node:path');
const {month}=require('./seasons');

// Commit pending results before starting the remote request. The account
// service already deduplicates by game_id if a committed response is lost.
function rankOutbox(accounts,file){
  const pending=new Map();
  let db,insert,remove,storageError=false;
  if(file){
    const {DatabaseSync}=require('node:sqlite');
    mkdirSync(dirname(resolve(file)),{recursive:true,mode:0o700});
    db=new DatabaseSync(file);
    db.exec('PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS pending_ranks(id TEXT PRIMARY KEY, payload TEXT NOT NULL, created INTEGER NOT NULL)');
    insert=db.prepare('INSERT OR IGNORE INTO pending_ranks VALUES (?,?,?)');
    remove=db.prepare('DELETE FROM pending_ranks WHERE id=?');
    for(const {id,payload,created} of db.prepare('SELECT * FROM pending_ranks ORDER BY created').all())
      pending.set(id,{result:JSON.parse(payload),created,saved:true});
  }
  function deliver(entry){
    if(entry.writing)return entry.writing;
    const {result,created}=entry;
    if(insert&&!entry.saved){
      try{insert.run(result.id,JSON.stringify(result),created);entry.saved=true;}
      catch(_){storageError=true;console.warn('排名待写队列无法落盘，继续尝试直接结算');}
    }
    entry.writing=Promise.resolve().then(()=>accounts.recordRankedMatch(result)).then(()=>{
      remove?.run(result.id);
      pending.delete(result.id);
    }).catch(()=>{
      entry.retryAt=Date.now()+10000;
      console.warn('排行榜结算等待重试');
    }).finally(()=>{entry.writing=null;});
    return entry.writing;
  }
  function enqueue(result){
    const created=Date.now();
    if(!pending.has(result.id))pending.set(result.id,{result:{...result,season:month(created)},created});
    return deliver(pending.get(result.id));
  }
  function retry(){
    for(const entry of pending.values())if(!entry.retryAt||entry.retryAt<=Date.now())deliver(entry);
  }
  function stats(){
    const oldest=pending.values().next().value;
    return {pending:pending.size,oldestMs:oldest?Math.max(0,Date.now()-oldest.created):0,onDisk:!!db,storageError};
  }
  async function close(){
    await Promise.all([...pending.values()].map(deliver));
    db?.close();
  }
  return {enqueue,retry,stats,close};
}
module.exports={rankOutbox};
