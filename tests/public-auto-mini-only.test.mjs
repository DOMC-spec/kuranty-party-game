import test from 'node:test';
import assert from 'node:assert/strict';
import {publicAutoEngine as E} from '../worker/public-auto-engine.mjs';
import {PACKS} from '../worker/questions.mjs';
const {newAutoGame,joinAutoGame,startAutoGame,advanceAutoGame,applyAutoAction,viewAutoGame,pauseAutoGame,resumeAutoGame}=E;
const v=(g,now,t='')=>viewAutoGame(g,t,now);
const act=(g,p,action,value,now,phaseId=g.phaseId)=>applyAutoAction(g,{action,value,phaseId},p.token,now);
const family=PACKS.find(p=>p.id==='family');
test('host mini-only runs 25 bonus games, never asks quiz, progress and task IDs are distinct',()=>{
 const g=newAutoGame(0),a=joinAutoGame(g,'Анна',0);startAutoGame(g,0,25,false,null,'mini-only');
 let now=0;
 for(let round=1;round<=25;round++){
  const state=v(g,now);assert.equal(state.mode,'mini-only');assert.equal(state.phase,'miniVote');assert.equal(state.round,round);assert.equal(state.completedRounds,round-1);assert.equal(state.totalRounds,25);assert.equal(state.question,null);assert.deepEqual(state.categories,[]);
  assert.ok(state.miniChoices.every(x=>['memory','sequence','odd','math','majority','memo'].includes(x.id)));
  // Let vote timeout choose least-played option; let subround answers expire.
  now=g.deadline;advanceAutoGame(g,now);assert.equal(g.phase,'mini');
  let transitions=0;while(g.phase==='mini'){now=g.deadline;advanceAutoGame(g,now);assert.ok(++transitions<=7)}
  assert.equal(g.phase,'miniReveal');assert.equal(v(g,now).completedRounds,round);assert.equal(v(g,now).question,null);now=g.deadline;advanceAutoGame(g,now);
 }
 assert.equal(g.phase,'finished');assert.equal(v(g,now).completedRounds,25);assert.equal(g.used.length,0);assert.equal(new Set(g.miniUsed.map(x=>x.kind+':'+x.index)).size,25);
 const pack=g.packId;act(g,a,'again',null,now);assert.equal(g.phase,'miniVote');assert.equal(v(g,now).mode,'mini-only');assert.equal(v(g,now).completedRounds,0);assert.notEqual(g.packId,pack);
});
test('mode-only default 5; manual pause and midnight freeze mini vote exactly',()=>{
 const g=newAutoGame(0),a=joinAutoGame(g,'Аня',0);startAutoGame(g,0,undefined,false,30000,'mini-only');
 assert.equal(g.totalRounds,5);const original=g.phaseId;pauseAutoGame(g,original,1000,{token:a.token});
 assert.equal(v(g,25000).midnight.active,true);assert.equal(v(g,25000).remainingMs,44000);const restored=v(g,76000);assert.equal(restored.paused,true);assert.equal(restored.midnight.done,true);
 resumeAutoGame(g,restored.phaseId,77000,{host:true});assert.equal(g.deadline,121000);assert.equal(g.phase,'miniVote');assert.throws(()=>act(g,a,'minivote','memory',77000,original));
});
for(const n of [1,2,3])test('midgame mode vote strict majority '+n+' guests preserves quiz score/history and limits to five minis',()=>{
 const g=newAutoGame(0),players=Array.from({length:n},(_,i)=>joinAutoGame(g,'Игрок '+i,0));startAutoGame(g,0);
 const tile=v(g,0).categories[0].questions[0];for(const p of players){if(g.phase!=='category')break;act(g,p,'vote',tile.id,0)}
 assert.equal(g.phase,'question');act(g,players[0],'answer',family.categories[0].questions[0].answers[0],1);assert.equal(g.phase,'reveal');advanceAutoGame(g,g.deadline);
 const now=7000,board=v(g,now),old=board.phaseId,needed=Math.floor(n/2)+1;
 const scores=g.players.map(p=>p.score),used=[...g.used];
 assert.equal(board.modeVoteNeeded,needed);assert.throws(()=>applyAutoAction(g,{action:'modevote',phaseId:old,value:'mini-only'},'',now));
 for(let i=0;i<needed;i++){
  act(g,players[i],'modevote','mini-only',now);
  if(i<needed-1){assert.equal(g.phase,'category');assert.equal(v(g,now).modeVoteCount,i+1);assert.equal(v(g,now,players[i].token).me.modeVoted,true);assert.equal(v(g,now,players[i+1].token).me.modeVoted,false);assert.throws(()=>act(g,players[i],'modevote','mini-only',now))}
 }
 const switched=v(g,now);assert.equal(switched.mode,'mini-only');assert.equal(switched.modeSwitched,true);assert.equal(switched.phase,'miniVote');assert.equal(switched.round,1);assert.equal(switched.ordinaryRoundsCompleted,1);assert.equal(switched.totalRounds,5);assert.deepEqual(g.players.map(p=>p.score),scores);assert.deepEqual(g.used,used);assert.throws(()=>act(g,players[0],'modevote','mini-only',now,old));
});
test('unmet mode vote resets on next category; late join cannot flip current vote',()=>{
 const g=newAutoGame(0),a=joinAutoGame(g,'А',0),b=joinAutoGame(g,'Б',0),c=joinAutoGame(g,'В',0);startAutoGame(g,0);
 const late=joinAutoGame(g,'Г',0);assert.throws(()=>act(g,late,'modevote','mini-only',0));
 act(g,a,'modevote','mini-only',1);const tile=v(g,1).categories[0].questions[0].id;act(g,b,'vote',tile,2);act(g,c,'vote',tile,3);assert.equal(g.phase,'question');
 advanceAutoGame(g,g.deadline);advanceAutoGame(g,g.deadline);assert.equal(v(g,40000).mode,'mix');assert.equal(v(g,40000).modeVoteCount,0);assert.equal(v(g,40000,late.token).me.eligible,true);
});
