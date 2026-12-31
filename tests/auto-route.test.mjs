import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCompanion} from '../companion/server.mjs';
const runner={model:'mock',status:async()=>'chatgpt',complete:async()=>JSON.stringify({text:'Добрый вечер!'})};
const voice={listVoices:async()=>[],synthesize:async()=>{throw Error('test silent')}};
test('auto room is created only on PC; one Start, private category votes and first correct reveal',async()=>{
 const service=createCompanion({runner,voice,port:0,gameMode:'local',localFile:':memory:',autoFile:':memory:'});
 const origin=await service.start();
 const call=async(path,body,guestToken='',session='')=>{const r=await fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'content-type':'application/json',origin}),...(guestToken?{authorization:'Bearer '+guestToken}:{}),...(session?{'X-Session':session}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:r.headers.get('content-type').includes('json')?await r.json():await r.text()}};
 try{
  const html=(await call('/auto')).data,session=html.match(/window\.KURANTY_AUTO_SESSION="([a-f0-9]{64})"/)[1];assert.ok(session);assert.equal((await call('/auto-api/create',{})).status,403);
  const room=(await call('/auto-api/create',{},'',session)).data;assert.ok(room.code);const code=room.code;
  const a=(await call('/auto-api/join',{code,name:'Аня'})).data,b=(await call('/auto-api/join',{code,name:'Миша'})).data;assert.ok(a.token&&b.token);
  let s=(await call('/auto-api/state?code='+code)).data;assert.equal(s.phase,'lobby');assert.equal((await call('/auto-api/start',{code,phaseId:s.phaseId},a.token)).status,403);
  s=(await call('/auto-api/start',{code,phaseId:s.phaseId},'',session)).data;assert.equal(s.phase,'category');const category=s.categories[0].questions[0].id;
  let next=(await call('/auto-api/vote',{code,phaseId:s.phaseId,value:category},a.token)).data;assert.equal(next.phase,'category');assert.equal(next.me.myVote,category);
  const hostVotes=(await call('/auto-api/state?code='+code,undefined,'',session)).data;assert.equal(hostVotes.voteBreakdown.length,1);assert.equal(hostVotes.voteBreakdown[0].names.length,1);assert.equal((await call('/auto-api/state?code='+code,undefined,b.token)).data.voteBreakdown,undefined);assert.equal((await call('/auto-api/state?code='+code)).data.voteBreakdown,undefined);
  const other=(await call('/auto-api/state?code='+code,undefined,b.token)).data;assert.equal(other.me.myVote,undefined);
  s=(await call('/auto-api/vote',{code,phaseId:s.phaseId,value:category},b.token)).data;assert.equal(s.phase,'question');assert.ok(s.question.text);assert.equal(s.result,null);assert.equal(s.question.answer,undefined);
  s=(await call('/auto-api/answer',{code,phaseId:s.phaseId,value:'неверный ответ'},a.token)).data;assert.equal(s.phase,'question');assert.equal(s.result,null);
  s=(await call('/auto-api/answer',{code,phaseId:s.phaseId,value:'неверный ответ'},b.token)).data;assert.equal(s.phase,'reveal');assert.ok(s.result.answer);assert.equal(s.players[0].score,0);
  assert.equal((await call('/auto-api/vote',{code,phaseId:s.phaseId-1,value:category},a.token)).status,409);
  assert.equal((await call('/auto-api/reset',{code,confirm:true},a.token)).status,403);
  assert.equal((await call('/auto-api/reset',{code,confirm:false},'',session)).status,409);
  assert.equal((await call('/auto-api/leave',{code},b.token)).status,200);
  const old=(await call('/auto-api/state?code='+code,undefined,b.token)).data;assert.ok(!old.me||old.me.active===false);
  const fresh=(await call('/auto-api/reset',{code,confirm:true},'',session)).data;assert.notEqual(fresh.code,code);assert.equal(fresh.phase,'lobby');assert.equal(fresh.players.length,0);assert.equal((await call('/auto-api/state?code='+code)).status,404);
 }finally{await new Promise(r=>service.server.close(r))}
});
