import {test} from 'node:test';
import assert from 'node:assert/strict';
import {midnightWindow,chimeWave} from '../companion/auto-midnight.mjs';
import {PACKS} from '../worker/questions.mjs';
import {createAutoRoutes} from '../companion/auto-routes.mjs';
import {createServer} from 'node:http';

async function fixture(fn){
 // A synthetic New Year in the process's local timezone, not the real clock.
 const at=new Date(2040,0,1).getTime(); let t=at-39000, bells=0;
 const routes=createAutoRoutes({file:':memory:',now:()=>t,tickMs:1e9,
  narratorFactory:()=>({onState(){},stop(){}}),
  playMidnight:async wav=>{assert.deepEqual(wav,chimeWave());bells++}});
 const server=createServer((req,res)=>routes.handle(req,res,{origin,validToken:v=>v==='host',session:'host'}));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 async function call(path,body,host=false,token=''){
  const r=await fetch(origin+'/auto-api/'+path,{method:body===undefined?'GET':'POST',
   headers:{...(host?{'x-session':'host'}:{}),...(token?{authorization:'Bearer '+token}:{}),...(body===undefined?{}:{origin,'content-type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:r.status,...await r.json()};
 }
 try {
  const room=await call('create',{},true),code=room.code;
  const a=await call('join',{code,name:'Аня'}),b=await call('join',{code,name:'Борис'});
  const round=await call('start',{code,phaseId:room.phaseId},true);
  const choice=round.categories[0].questions[0].id;
  await call('vote',{code,phaseId:round.phaseId,value:choice},false,a.token);
  const q=await call('vote',{code,phaseId:round.phaseId,value:choice},false,b.token);
  assert.equal(q.phase,'question');
  await fn({at,tick:async(n,host=false)=>{t=at+n;return call('state?code='+code,undefined,host)},call,code,q,a,b,bells:()=>bells});
 }finally{routes.stop();await new Promise(r=>server.close(r))}
}
test('screen absent before midnight, returns during show: deadline extends by union exactly once and bell rings once',()=>fixture(async({tick,at,q,bells,call,code,a})=>{
 // Started question at -39s, last screen seen -39s, absence detected -23s.
 const absent=await tick(-23000);assert.equal(absent.waitingForScreen,true);
 assert.equal((await tick(-10000)).midnight,true);
 assert.equal((await tick(-2000,true)).midnight,true);
 await tick(0,true);await tick(1000,true);assert.equal(bells(),1);
 await tick(44000,true);
 const resumed=await tick(45000,true);
 assert.equal(resumed.midnight,false);assert.equal(resumed.waitingForScreen,false);
 assert.equal(resumed.deadline,q.deadline+68000);assert.equal(resumed.phase,'question');
 assert.equal(resumed.players.reduce((n,p)=>n+p.score,0),0);
 const next=await tick(46000,true);assert.equal(next.deadline,resumed.deadline);assert.equal(bells(),1);
 const item=PACKS.flatMap(p=>p.categories.flatMap(c=>c.questions)).find(x=>x.id===q.question.id);
 const scored=await call('answer',{code,phaseId:next.phaseId,value:item.answers[0]},false,a.token);
 assert.equal(scored.phase,'reveal');assert.equal(scored.players.reduce((n,p)=>n+p.score,0),item.points);
 const repeated=await call('answer',{code,phaseId:next.phaseId,value:item.answers[0]},false,a.token);
 assert.equal(repeated.status,409);
 assert.equal((await tick(47000,true)).players.reduce((n,p)=>n+p.score,0),item.points);
}));
test('screen disappears during midnight, returns after show: one frozen interval',()=>fixture(async({tick,at,q,bells})=>{
 await tick(-11000,true);await tick(-10000,true);await tick(0,true);assert.equal(bells(),1);
 const absent=await tick(45000);assert.equal(absent.waitingForScreen,true);
 const resumed=await tick(55000,true);
 assert.equal(resumed.waitingForScreen,false);assert.equal(resumed.deadline,q.deadline+65000);assert.equal(resumed.phase,'question');assert.equal(bells(),1);
}));
test('screen stays online: ordinary midnight only',()=>fixture(async({tick,q,bells})=>{
 await tick(-11000,true);await tick(-10000,true);await tick(0,true);await tick(44000,true);
 const resumed=await tick(45000,true);assert.equal(resumed.waitingForScreen,false);
 assert.equal(resumed.deadline,q.deadline+55000);assert.equal(bells(),1);
}));

test('guest manual pause preserves exact timer, phase, score and vote and rejects another guest resume',()=>fixture(async({tick,at,q,call,code,a,b})=>{
 await tick(-30000,true);
 const denied=await call('pause',{code,phaseId:q.phaseId,paused:true},false,'invalid');assert.equal(denied.status,403);
 const paused=await call('pause',{code,phaseId:q.phaseId,paused:true},false,a.token);assert.equal(paused.status,200);assert.equal(paused.paused,true);assert.equal(paused.pausedBy,'Аня');assert.equal(paused.canResume,true);assert.equal(paused.pausedRemainingMs,21000);assert.equal(paused.phaseId,q.phaseId);assert.equal(paused.question,null);
 const later=await tick(-20000,true);assert.equal(later.pausedRemainingMs,21000);assert.equal(later.phaseId,q.phaseId);assert.equal(later.players.reduce((n,p)=>n+p.score,0),0);
 const item=PACKS.flatMap(p=>p.categories.flatMap(c=>c.questions)).find(x=>x.id===q.question.id);
 assert.equal((await call('answer',{code,phaseId:q.phaseId,value:item.answers[0]},false,a.token)).status,409);
 assert.equal((await call('pause',{code,phaseId:q.phaseId,paused:false},false,b.token)).status,403);
 const resumed=await call('pause',{code,phaseId:q.phaseId,paused:false},false,a.token);assert.equal(resumed.paused,false);assert.equal(resumed.phaseId,q.phaseId);assert.equal(resumed.deadline,q.deadline+10000);
 const scored=await call('answer',{code,phaseId:q.phaseId,value:item.answers[0]},false,a.token);assert.equal(scored.phase,'reveal');assert.equal(scored.players.reduce((n,p)=>n+p.score,0),item.points);
}));
test('manual pause across screen loss and midnight shifts deadline by one union interval only',()=>fixture(async({tick,q,bells,call,code})=>{
 await tick(-30000,true);
 const pause=await call('pause',{code,phaseId:q.phaseId,paused:true},true);assert.equal(pause.paused,true);assert.equal(pause.pausedRemainingMs,21000);
 await tick(-14000);await tick(-10000);await tick(-2000,true);
 const at=await tick(0,true);assert.equal(at.midnight,true);assert.equal(at.paused,true);assert.equal(bells(),1);
 await tick(44000,true);const after=await tick(45000,true);assert.equal(after.midnight,false);assert.equal(after.paused,true);assert.equal(after.pausedRemainingMs,21000);assert.equal(after.phaseId,q.phaseId);
 await tick(46000,true);const resumed=await call('pause',{code,phaseId:q.phaseId,paused:false},true);assert.equal(resumed.deadline,q.deadline+76000);assert.equal(resumed.paused,false);assert.equal(bells(),1);
}));