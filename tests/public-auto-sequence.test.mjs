import test from 'node:test';
import assert from 'node:assert/strict';
import {publicAutoEngine as E} from '../worker/public-auto-engine.mjs';
const {newAutoGame,joinAutoGame,startAutoGame,advanceAutoGame,applyAutoAction,viewAutoGame,pauseAutoGame,resumeAutoGame,leaveAutoGame}=E;
const view=(g,now,t='')=>viewAutoGame(g,t,now);
const act=(g,p,action,value,now,phaseId=g.phaseId)=>applyAutoAction(g,{action,value,phaseId},p.token,now);
function sequenceRoom({count=5,midnight=null,kind='sequence'}={}){
 const g=newAutoGame(0,{rounds:5}),players=Array.from({length:count},(_,i)=>joinAutoGame(g,'Игрок '+i,0));startAutoGame(g,0,5,false,midnight);
 let now=0;
 for(let round=1;round<=3;round++){
  const tile=view(g,now).categories.flatMap(c=>c.questions).find(q=>!q.used).id;
  for(const p of players){if(g.phase!=='category')break;act(g,p,'vote',tile,now)}
  assert.equal(g.phase,'question');now=g.deadline;advanceAutoGame(g,now);now=g.deadline;advanceAutoGame(g,now);
 }
 assert.equal(g.phase,'miniVote');assert.ok(view(g,now).miniChoices.some(x=>x.id===kind));
 for(const p of players){if(g.phase!=='miniVote')break;act(g,p,'minivote',kind,now)}
 assert.equal(g.mini.kind,kind);return {g,players,now};
}
test('three sequence rounds, one symbol per slot, no secret in answer snapshots, exact scoring and ties',()=>{
 const {g,players,now:start}=sequenceRoom();let now=start;
 const [a,b,c,d,e]=players,seen=new Set();
 const bad=n=>(n+1)%4;
 for(const [subround,L] of [[1,4],[2,6],[3,8]]){
  assert.equal(g.phase,'mini');const memo=view(g,now).mini;
  assert.equal(memo.subround,subround);assert.equal(memo.length,L);assert.equal(memo.stage,'memorize');assert.equal(memo.symbols.length,4);assert.equal(memo.currentSymbol,g.mini.pattern[0]);
  assert.ok(!('pattern'in memo||'sequence'in memo));assert.ok(!JSON.stringify(view(g,now)).includes('"sequenceHistory"'));
  assert.equal(view(g,now+1200).mini.currentSymbol,null);assert.equal(view(g,now+1500).mini.currentSymbol,g.mini.pattern[1]);
  assert.throws(()=>act(g,a,'minianswer',Array(L).fill(0),now));
  const pattern=[...g.mini.pattern],key=pattern.join('');assert.ok(!seen.has(key));seen.add(key);
  assert.ok(pattern.every((x,i)=>i===0||x!==pattern[i-1]));
  const stale=g.phaseId;now=g.deadline;advanceAutoGame(g,now);
  const answer=view(g,now).mini;assert.equal(answer.stage,'answer');assert.equal(answer.currentSymbol,null);assert.equal(answer.step,null);assert.ok(!('pattern'in answer||'sequence'in answer));assert.equal(view(g,now).miniResult,null);
  assert.throws(()=>act(g,a,'minianswer',pattern,now,stale));assert.throws(()=>act(g,a,'minianswer',[0],now));assert.throws(()=>act(g,a,'minianswer',Array(L).fill(9),now));
  act(g,a,'minianswer',pattern,now);assert.deepEqual(view(g,now,a.token).mini.myAnswer,pattern);assert.equal(view(g,now,b.token).mini.myAnswer,undefined);assert.throws(()=>act(g,a,'minianswer',pattern,now));
  act(g,b,'minianswer',pattern,now);act(g,c,'minianswer',pattern.map((x,i)=>i<2?bad(x):x),now);act(g,d,'minianswer',pattern.map(bad),now);act(g,e,'minianswer',pattern.map((x,i)=>i===0?x:bad(x)),now);
  if(subround<3){assert.equal(g.mini.subround,subround+1);assert.equal(view(g,now,a.token).mini.myRoundMatches,L);assert.equal(g.players[0].score,0)}
 }
 assert.equal(g.phase,'miniReveal');const result=view(g,now).miniResult;assert.equal(result.maxMatches,18);assert.deepEqual(result.answers.map(x=>[x.correctPositions,x.rank,x.points]),[[18,1,300],[18,1,300],[12,2,200],[3,3,100],[0,null,0]]);
 const scores=g.players.map(p=>p.score);assert.throws(()=>act(g,a,'minianswer',[0],now));assert.deepEqual(g.players.map(p=>p.score),scores);
 assert.equal(view(g,now).mini.currentSymbol,null);assert.equal(g.mini.pattern,null);
 advanceAutoGame(g,g.deadline);assert.equal(g.phase,'category');assert.equal(g.round,4);
});
test('sequence manual pause freezes exact playback slot, hides symbol, stale phase rejects and late join stays ineligible',()=>{
 const {g,players,now}=sequenceRoom({count:2});const [a,b]=players,t=now+1700;
 const before=view(g,t).mini,oldId=g.phaseId;assert.equal(before.step,2);
 pauseAutoGame(g,g.phaseId,t,{token:a.token});const paused=view(g,t+5000);assert.equal(paused.paused,true);assert.equal(paused.mini.currentSymbol,null);assert.equal(paused.remainingMs,4300);
 const late=joinAutoGame(g,'Поздний',t+5000);assert.equal(view(g,t+5000,late.token).me.eligible,false);
 resumeAutoGame(g,g.phaseId,t+6000,{host:true});const after=view(g,t+6000).mini;assert.equal(after.step,before.step);assert.equal(after.currentSymbol,before.currentSymbol);
 advanceAutoGame(g,g.deadline);const current=g.deadline-1000;assert.throws(()=>act(g,a,'minianswer',g.mini.pattern,current,oldId));assert.throws(()=>act(g,late,'minianswer',g.mini.pattern,current));
 const pattern=[...g.mini.pattern];act(g,a,'minianswer',pattern,current);leaveAutoGame(g,b.token,current);assert.equal(g.mini.subround,2);assert.equal(view(g,current,late.token).me.eligible,false);assert.equal(view(g,current).totalEligible,1);
});
test('absolute New Year show freezes Simon playback without revealing symbols and preserves exact slot',()=>{
 const {g,now}=sequenceRoom({count:2,midnight:120000});assert.equal(now,108000);assert.equal(g.deadline,114000);
 const before=view(g,109000);assert.equal(before.mini.step,1);
 const show=view(g,111000);assert.equal(show.midnight.active,true);assert.equal(show.mini.currentSymbol,null);assert.equal(show.deadline,null);
 const restored=view(g,166000);assert.equal(restored.midnight.done,true);assert.equal(restored.deadline,169000);assert.equal(restored.mini.step,3);
});
for(const kind of ['odd','math'])test(kind+': three original tasks, hidden answer index, accuracy ranks without speed scoring',()=>{
 const {g,players,now:start}=sequenceRoom({count:5,kind});let now=start;
 const [a,b,c,d,e]=players,seen=new Set();
 for(let round=1;round<=3;round++){
  const m=view(g,now).mini,secret=g.mini.challenge.answerIndex;
  assert.equal(m.kind,kind);assert.equal(m.subround,round);assert.equal(m.stage,'answer');assert.equal(m.totalSubrounds,3);assert.equal(view(g,now).miniResult,null);assert.ok(!('answerIndex'in m||'challenge'in m));
  if(kind==='odd'){const size=round+2;assert.equal(m.gridSize,size);assert.equal(m.tiles.length,size**2);const counts=new Map();for(const n of m.tiles)counts.set(n,(counts.get(n)??0)+1);assert.deepEqual([...counts.values()].sort((a,b)=>a-b),[1,size**2-1]);assert.equal(counts.get(m.tiles[secret]),1);assert.equal(m.symbols.length,4);assert.ok(!seen.has(m.tiles.join('')));seen.add(m.tiles.join(''))}
  else {assert.equal(m.options.length,4);assert.equal(new Set(m.options).size,4);assert.match(m.prompt,/^[\d ×+=?]+$/);const nums=m.prompt.match(/\d+/g).map(Number),expected=nums.length===3?nums[0]*nums[1]+nums[2]:m.prompt.includes('×')?nums[0]*nums[1]:nums[0]+nums[1];assert.equal(Number(m.options[secret]),expected);assert.ok(!seen.has(m.prompt));seen.add(m.prompt)}
  const wrong=(secret+1)%(kind==='odd'?m.tiles.length:4),phaseId=g.phaseId;
  assert.throws(()=>act(g,a,'minianswer',-1,now));act(g,a,'minianswer',secret,now);assert.equal(view(g,now,b.token).mini.myAnswer,undefined);assert.throws(()=>act(g,a,'minianswer',wrong,now));
  act(g,b,'minianswer',secret,now);act(g,c,'minianswer',round<=2?secret:wrong,now);act(g,d,'minianswer',wrong,now);act(g,e,'minianswer',round===1?secret:wrong,now);
  if(round<3){assert.equal(g.mini.subround,round+1);assert.throws(()=>act(g,a,'minianswer',secret,now,phaseId));assert.equal(g.players[0].score,0)}
 }
 assert.equal(g.phase,'miniReveal');assert.equal(g.mini.challenge,null);assert.deepEqual(view(g,now).miniResult.answers.map(x=>[x.correctPositions,x.rank,x.points]),[[3,1,300],[3,1,300],[2,2,200],[1,3,100],[0,null,0]]);
});
