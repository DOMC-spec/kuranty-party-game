import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAutoRoutes} from '../companion/auto-routes.mjs';
import {createServer} from 'node:http';
import {PACKS} from '../worker/questions.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
async function rig(fn,{persist=false}={}){
 let t=new Date(2040,5,1,16).getTime(),readings=[],stops=0,server,origin,routes;const folder=persist?await mkdtemp(join(tmpdir(),'kuranty-pause-')):null;const file=folder?join(folder,'room.json'):':memory:';
 const open=async()=>{routes=createAutoRoutes({file,now:()=>t,tickMs:1e9,narratorFactory:()=>({onState(s){if(s.phase==='question')return new Promise(resolve=>readings.push(resolve))},stop(){stops++}})});server=createServer((req,res)=>routes.handle(req,res,{origin,validToken:v=>v==='host',session:'host'}));await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;};
 const close=async()=>{routes.stop();await new Promise(r=>server.close(r))};
 await open();
 const call=async(path,body,host=false,token='')=>{const r=await fetch(origin+'/auto-api/'+path,{method:body===undefined?'GET':'POST',headers:{...(host?{'x-session':'host'}:{}),...(token?{authorization:'Bearer '+token}:{}),...(body===undefined?{}:{origin,'content-type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,...await r.json()}};
 try{const room=await call('create',{},true),code=room.code,a=await call('join',{code,name:'Аня'}),b=await call('join',{code,name:'Борис'}),round=await call('start',{code,phaseId:room.phaseId},true);const qid=round.categories[0].questions[0].id;
  await call('vote',{code,phaseId:round.phaseId,value:qid},false,a.token);
  const q=await call('vote',{code,phaseId:round.phaseId,value:qid},false,b.token);
  assert.equal(q.phase,'question');assert.equal(q.reading,true);assert.ok(q.readingRemainingMs>0);
  const item=PACKS.flatMap(p=>p.categories.flatMap(c=>c.questions)).find(x=>x.id===qid);
  const state=(host=true,token='')=>call('state?code='+code,undefined,host,token);
  await fn({call,state,advance:async(ms)=>{t+=ms;return state()},getTime:()=>t,readings,code,a,b,q,item,stops:()=>stops,restart:async(ms)=>{await close();t+=ms;await open();return call('create',{},true)}});
 }finally{await close();if(folder)await rm(folder,{recursive:true,force:true})}
}
test('question cannot be answered before local speech completes; gives full 30s after playback',()=>rig(async({call,state,advance,getTime,readings,code,a,q,item})=>{
 const blocked=await call('answer',{code,phaseId:q.phaseId,value:item.answers[0]},false,a.token);assert.equal(blocked.status,409);
 await advance(3000);assert.equal((await state()).reading,true);readings[0]();await new Promise(r=>setImmediate(r));
 const open=await state();assert.equal(open.reading,false);assert.equal(open.deadline,getTime()+30000);
 const scored=await call('answer',{code,phaseId:open.phaseId,value:item.answers[0]},false,a.token);assert.equal(scored.phase,'reveal');assert.equal(scored.players.reduce((n,p)=>n+p.score,0),item.points);
}));
test('pause during reading cancels stale completion and resumes reading before full answer window',()=>rig(async({call,state,advance,getTime,readings,code,a,b,q,item,stops})=>{
 const paused=await call('pause',{code,phaseId:q.phaseId,paused:true},false,a.token);assert.equal(paused.paused,true);assert.equal(paused.question,null);assert.equal(paused.pausedBy,'Аня');
 readings[0]();await new Promise(r=>setImmediate(r));await advance(4000);assert.equal((await state()).reading,true);
 assert.equal((await call('pause',{code,phaseId:q.phaseId,paused:false},false,b.token)).status,403);
 const resumed=await call('pause',{code,phaseId:q.phaseId,paused:false},true);assert.equal(resumed.paused,false);assert.equal(resumed.reading,true);assert.ok(readings.length>=2);assert.ok(stops()>=1);
 readings.at(-1)();await new Promise(r=>setImmediate(r));const open=await state();assert.equal(open.reading,false);assert.equal(open.deadline,getTime()+30000);
}));
test('bounded reading fallback opens answers despite hung TTS',()=>rig(async({advance,state,getTime,q})=>{
 let current=q;for(let i=0;i<10&&current.reading;i++)current=await advance(5000);
 assert.equal(current.reading,false);assert.ok(current.deadline-getTime()>=25000);
}));
test('guest pause survives server restart, same code/name/score, host emergency resume',()=>rig(async({call,state,advance,getTime,readings,code,a,q,restart})=>{
 readings[0]();await new Promise(r=>setImmediate(r));await advance(2000);const open=await state();assert.equal(open.reading,false);
 const paused=await call('pause',{code,phaseId:q.phaseId,paused:true},false,a.token);assert.equal(paused.pausedRemainingMs,28000);
 const restored=await restart(60000);assert.equal(restored.code,code);assert.equal(restored.paused,true);assert.equal(restored.pausedBy,'Аня');assert.equal(restored.pausedRemainingMs,28000);
 const guest=await state(false,a.token);assert.equal(guest.canResume,true);assert.equal(guest.question,null);
 const resumed=await call('pause',{code,phaseId:q.phaseId,paused:false},true);assert.equal(resumed.paused,false);assert.equal(resumed.deadline,getTime()+28000);
},{persist:true}));
test('pause during category voting retains existing vote, blocks further vote, resumes with same phase',async()=>{
 const at=new Date(2040,5,1,16).getTime();let t=at;
 const routes=createAutoRoutes({file:':memory:',now:()=>t,tickMs:1e9,narratorFactory:()=>({onState(){},stop(){}})});
 const server=createServer((req,res)=>routes.handle(req,res,{origin,validToken:v=>v==='host',session:'host'}));await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const call=async(path,body,host=false,token='')=>{const r=await fetch(origin+'/auto-api/'+path,{method:body===undefined?'GET':'POST',headers:{...(host?{'x-session':'host'}:{}),...(token?{authorization:'Bearer '+token}:{}),...(body===undefined?{}:{origin,'content-type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,...await r.json()}};
 try{const room=await call('create',{},true),code=room.code,a=await call('join',{code,name:'Аня'}),b=await call('join',{code,name:'Борис'}),round=await call('start',{code,phaseId:room.phaseId},true),tile=round.categories[0].questions[0].id;
 const first=await call('vote',{code,phaseId:round.phaseId,value:tile},false,a.token);assert.equal(first.voteCount,1);
 t+=3000;const pause=await call('pause',{code,phaseId:round.phaseId,paused:true},false,b.token);assert.equal(pause.voteCount,1);assert.equal(pause.paused,true);assert.equal(pause.pausedRemainingMs,42000);assert.equal(pause.categories.length,0);
 assert.equal((await call('vote',{code,phaseId:round.phaseId,value:tile},false,b.token)).status,409);
 t+=8000;const resume=await call('pause',{code,phaseId:round.phaseId,paused:false},false,b.token);assert.equal(resume.voteCount,1);assert.equal(resume.deadline,round.deadline+8000);
 const aState=await call('state?code='+code,undefined,false,a.token);assert.equal(aState.me.myVote,tile);
 const q=await call('vote',{code,phaseId:round.phaseId,value:tile},false,b.token);assert.equal(q.phase,'question');
 }finally{routes.stop();await new Promise(r=>server.close(r))}
});