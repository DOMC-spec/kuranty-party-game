import test from 'node:test';
import assert from 'node:assert/strict';
import {newAutoGame,startAutoGame,joinAutoGame,leaveAutoGame,advanceAutoGame,applyAutoAction,viewAutoGame,AutoError} from '../companion/auto-engine.mjs';
import {PACKS} from '../worker/questions.mjs';
const pack=PACKS.find(p=>p.id==='family');const lookup=id=>pack.categories.flatMap(c=>c.questions).find(q=>q.id===id);
const v=(g,now=0,t='')=>viewAutoGame(g,t,now);
const act=(g,t,action,value,now=0,phaseId=g.phaseId)=>applyAutoAction(g,{action,value,phaseId},t,now);
test('auto lobby waits for host Start, private voting, first correct wins, late join next question',()=>{
 const g=newAutoGame(0),a=joinAutoGame(g,'Анна',0),b=joinAutoGame(g,'Борис',0);
 assert.equal(v(g,50000).phase,'lobby');assert.throws(()=>act(g,'','ready',null),AutoError);
 act(g,a.token,'ready',null,60000);assert.equal(v(g,89999).phase,'lobby');assert.equal(v(g,90000).phase,'lobby');startAutoGame(g,90000);assert.equal(v(g,90000).phase,'category');
 const c=v(g,90000).categories[0],phaseId=g.phaseId;act(g,a.token,'vote',c.id,90001);
 assert.equal(v(g,90001,a.token).me.myVote,c.questions[0].id);assert.equal(v(g,90001,b.token).me.myVote,undefined);assert.equal(v(g,90001).voteCount,1);
 const late=joinAutoGame(g,'Вера',90002);assert.throws(()=>act(g,late.token,'vote',c.id,90003));assert.throws(()=>act(g,a.token,'vote',c.id,90003));
 act(g,b.token,'vote',c.id,90004);assert.equal(g.phase,'question');assert.equal(g.deadline,120004);assert.equal(v(g,90004).question.category,c.title);assert.throws(()=>act(g,a.token,'answer','x',90005,phaseId));
 assert.throws(()=>act(g,late.token,'answer','x',90005));assert.equal(v(g,90005,late.token).me.eligible,false);assert.equal(v(g,90005).result,null);
 const q=lookup(g.questionId);act(g,a.token,'answer','неверный ответ',90006);
 assert.equal(v(g,90006,a.token).me.myAnswer,'неверный ответ');assert.equal(v(g,90006,b.token).me.myAnswer,undefined);assert.equal(v(g,90006).answerCount,1);assert.throws(()=>act(g,a.token,'answer','another',90007));
 act(g,b.token,'answer',q.answers[0].toUpperCase()+'.',90008);assert.equal(g.phase,'reveal');assert.equal(g.deadline,96008);assert.equal(v(g,90008).result.answer,q.answers[0]);assert.equal(v(g,90008).players[0].score,100);assert.equal(v(g,90008).result.answers.length,2);
 assert.equal(v(g,96008,late.token).phase,'category');assert.equal(v(g,96008,late.token).me.eligible,true);assert.equal(v(g,96008).round,2);assert.ok(!JSON.stringify(v(g,96008)).includes(a.token));
});
test('15 question match, no repeats, deterministic least-used tie, reload, repeat majority without PC',()=>{
 let g=newAutoGame(0),a=joinAutoGame(g,'А',0),b=joinAutoGame(g,'Б',0),now=0;act(g,a.token,'ready',null,now);act(g,b.token,'ready',null,now);
 now=10000;startAutoGame(g,now);assert.equal(g.phase,'category');const seen=new Set(),cats=new Set();let score=0;
 for(let i=0;i<15;i++){
  const voteEnd=g.deadline;advanceAutoGame(g,voteEnd);now=voteEnd;if(g.phase==='roulette'){now=g.deadline;advanceAutoGame(g,now)}
  const q=v(g,now).question;assert.ok(!seen.has(q.id));seen.add(q.id);cats.add(q.category);
  const oldPhase=g.phaseId;const answer=lookup(q.id).answers[0];act(g,a.token,'answer',answer,now);
  assert.throws(()=>act(g,b.token,'answer',answer,now,oldPhase));
  const points=v(g,now).players[0].score;score+=q.points;assert.equal(points,score);assert.equal(v(g,now).phase,'reveal');
  g=JSON.parse(JSON.stringify(g));now=g.deadline;advanceAutoGame(g,now);if(g.phase==='miniVote'){now=g.deadline;advanceAutoGame(g,now)}if(g.phase==='mini'){while(g.phase==='mini'){now=g.deadline;advanceAutoGame(g,now)}assert.equal(g.phase,'miniReveal');now=g.deadline;advanceAutoGame(g,now)}
 }
 assert.equal(seen.size,15);assert.ok(cats.size>=1);assert.equal(g.phase,'finished');
 act(g,a.token,'again',null,now);assert.equal(v(g,now,a.token).me.again,true);assert.equal(g.phase,'finished');
 act(g,b.token,'again',null,now);assert.equal(g.phase,'category');assert.equal(g.round,1);assert.equal(v(g,now).players[0].score,0);assert.equal(g.used.length,0);
});
test('invalid input, name normalization, participant limit, no secret candidate on public state',()=>{
 const g=newAutoGame(0);assert.throws(()=>joinAutoGame(g,' ',0),AutoError);const a=joinAutoGame(g,'Ёж',0);assert.throws(()=>joinAutoGame(g,'еж',0));
 for(let i=0;i<19;i++)joinAutoGame(g,'гость '+i,0);assert.throws(()=>joinAutoGame(g,'двадцать первый',0));
 act(g,a.token,'ready',null,0);startAutoGame(g,30000);assert.equal(g.phase,'category');
 assert.throws(()=>act(g,a.token,'vote','invalid',30000));assert.ok(!JSON.stringify(v(g,30000)).includes(a.token));
});
test('host starts only once; lobby never starts from guests; wrong answers reveal only at completion',()=>{
 const g=newAutoGame(0);assert.throws(()=>startAutoGame(g,0));
 const a=joinAutoGame(g,'Анна',0);act(g,a.token,'ready',null,0);
 assert.equal(v(g,90000).phase,'lobby');assert.equal(g.deadline,null);
 const b=joinAutoGame(g,'Борис',95000);act(g,b.token,'ready',null,95000);assert.equal(v(g,10000000).phase,'lobby');
 startAutoGame(g,10000000);assert.throws(()=>startAutoGame(g,10000001));advanceAutoGame(g,g.deadline);if(g.phase==='roulette')advanceAutoGame(g,g.deadline);
 const t=g.deadline-1000;act(g,a.token,'answer','не знаю',t);assert.equal(v(g,t).result,null);
 act(g,b.token,'answer','тоже не знаю',t);assert.equal(v(g,t).phase,'reveal');assert.equal(v(g,t).players.every(p=>p.score===0),true);
});
test('five minis cycle, hidden secrets, memory stage scoped, nearest ties and majority points awarded once',()=>{
 const g=newAutoGame(0),a=joinAutoGame(g,'Анна',0),b=joinAutoGame(g,'Борис',0);startAutoGame(g,0);let now=0;
 const jump=()=>{now=g.deadline;advanceAutoGame(g,now)};
 const kinds=[],closestPrompts=new Set();
 for(let round=1;round<=15;round++){
  assert.equal(g.phase,'category');jump();if(g.phase==='roulette')jump();assert.equal(g.phase,'question');jump();assert.equal(g.phase,'reveal');jump();
  if(round%3!==0)continue;
  assert.equal(g.phase,'miniVote');jump();assert.equal(g.phase,'mini');const m=v(g,now).mini;kinds.push(m.kind);
  assert.equal(v(g,now).miniResult,null);assert.ok(!('target'in m||'answerIndex'in m||'winnerIndex'in m));
  const score0=g.players.map(p=>p.score);
  if(m.kind==='memory'){
   const words=m.words,oldId=g.phaseId;assert.equal(words.length,6);assert.equal(m.options,undefined);assert.equal(g.deadline-now,12000);assert.throws(()=>act(g,a.token,'minianswer',0,now));
   jump();const answer=v(g,now).mini;assert.equal(answer.stage,'answer');assert.equal(answer.words,undefined);assert.equal(g.deadline-now,20000);
   const position=Number(answer.prompt.match(/\d+/)[0])-1,index=answer.options.indexOf(words[position]);assert.throws(()=>act(g,a.token,'minianswer',index,now,oldId));
   act(g,a.token,'minianswer',index,now);act(g,b.token,'minianswer',index,now);assert.equal(v(g,now).miniResult.answerIndex,index);assert.deepEqual(g.players.map(p=>p.score),score0.map(x=>x+200));
  }else if(m.kind==='sequence'){for(let i=0;i<3;i++){const mem=v(g,now).mini,pattern=g.mini.patterns[i].slice();assert.equal(mem.pattern,undefined);assert.equal(mem.subround,i+1);assert.equal(pattern.length,[4,6,8][i]);const oldId=g.phaseId;jump();assert.equal(v(g,now).mini.pattern,undefined);assert.throws(()=>act(g,a.token,'minianswer',pattern,now,oldId));act(g,a.token,'minianswer',pattern,now);act(g,b.token,'minianswer',pattern,now);}assert.equal(v(g,now).miniResult.answers[0].accuracy,18);assert.deepEqual(g.players.map(p=>p.score),score0.map(x=>x+300));
  }else if(m.kind==='closest'){
   assert.ok(!closestPrompts.has(m.prompt));closestPrompts.add(m.prompt);
   act(g,a.token,'minianswer',50,now);assert.equal(v(g,now,a.token).mini.myAnswer,50);assert.equal(v(g,now,b.token).mini.myAnswer,undefined);assert.throws(()=>act(g,a.token,'minianswer',99,now));
   act(g,b.token,'minianswer',50,now);assert.ok(Number.isFinite(v(g,now).miniResult.target));assert.deepEqual(g.players.map(p=>p.score),score0.map(x=>x+300));
  }else if(m.kind==='majority'){
   act(g,a.token,'minianswer',1,now);act(g,b.token,'minianswer',1,now);assert.equal(v(g,now).miniResult.winnerIndex,1);assert.deepEqual(v(g,now).miniResult.counts,[0,2,0,0]);assert.deepEqual(g.players.map(p=>p.score),score0.map(x=>x+150));
  }else{
   assert.throws(()=>act(g,a.token,'minianswer',4,now));act(g,a.token,'minianswer',1,now);act(g,b.token,'minianswer',1,now);assert.equal(v(g,now).miniResult.answerIndex,1);assert.deepEqual(g.players.map(p=>p.score),score0.map(x=>x+200));
  }
  assert.equal(g.phase,'miniReveal');const after=g.players.map(p=>p.score);assert.throws(()=>act(g,a.token,'minianswer',0,now));assert.deepEqual(g.players.map(p=>p.score),after);jump();
 }
 assert.deepEqual(kinds,['closest','blitz','memory','majority','sequence']);assert.equal(g.phase,'finished');
});
test('repeat rotates every pack with legacy snapshot fallback and no duplicate pack until cycle',()=>{
 const g=newAutoGame(0,{rounds:1}),a=joinAutoGame(g,'Анна',0);let now=0;
 delete g.packId;delete g.packIndex;assert.equal(v(g,now).packId,pack.id);
 startAutoGame(g,now);const seen=new Set(),first=v(g,now).packId;
 for(let i=0;i<PACKS.length;i++){
  const state=v(g,now);assert.ok(!seen.has(state.packId));seen.add(state.packId);
  assert.deepEqual(state.categories.map(c=>c.id),PACKS.find(p=>p.id===state.packId).categories.map(c=>c.id));
  for(let j=0;j<4&&g.phase!=='finished';j++){now=g.deadline;advanceAutoGame(g,now)}
  assert.equal(g.phase,'finished');act(g,a.token,'again',null,now);
 }
 assert.equal(seen.size,PACKS.length);assert.equal(v(g,now).packId,first);
});
test('tile board hides answers, strict majority direct, high-value scoring, no majority roulette nominees only',()=>{
 const g=newAutoGame(0),a=joinAutoGame(g,'Анна',0),b=joinAutoGame(g,'Борис',0),c=joinAutoGame(g,'Вера',0);
 assert.throws(()=>startAutoGame(g,0,9));startAutoGame(g,0,5);assert.equal(g.totalRounds,5);assert.equal(g.deadline,45000);
 const state=v(g),tile=state.categories[0].questions.find(q=>q.points===500);
 assert.deepEqual(Object.keys(tile).sort(),['id','points','used']);assert.equal(state.question,null);
 act(g,a.token,'vote',tile.id,1);assert.equal(v(g,1,b.token).me.myVote,undefined);act(g,b.token,'vote',tile.id,2);assert.equal(g.phase,'question');
 assert.equal(v(g,2).question.id,tile.id);act(g,c.token,'answer',lookup(tile.id).answers[0],3);assert.equal(v(g,3).players[0].score,500);assert.equal(g.deadline,6003);
 advanceAutoGame(g,6003);const opts=v(g,6003).categories.flatMap(c=>c.questions).filter(q=>!q.used).slice(0,3);
 act(g,a.token,'vote',opts[0].id,6004);act(g,b.token,'vote',opts[1].id,6005);act(g,c.token,'vote',opts[2].id,6006);
 assert.equal(g.phase,'roulette');const r=v(g,6006);assert.deepEqual(new Set(r.roulette.choices.map(x=>x.id)),new Set(opts.map(x=>x.id)));assert.ok(opts.some(x=>x.id===r.roulette.winnerId));assert.equal(r.question,null);assert.equal(g.deadline,9006);advanceAutoGame(g,9006);assert.equal(v(g,9006).question.id,r.roulette.winnerId);
});
test('leave removes lobby players and in-game inactivity keeps results but excludes next round',()=>{
 const g=newAutoGame(0),a=joinAutoGame(g,'Анна',0),b=joinAutoGame(g,'Борис',0),c=joinAutoGame(g,'Вера',0);
 leaveAutoGame(g,c.token,0);assert.equal(v(g,0).activeCount,2);assert.equal(v(g,0,c.token).me,null);
 startAutoGame(g,0);const tile=v(g).categories[0].questions[0];act(g,a.token,'vote',tile.id,1);
 leaveAutoGame(g,b.token,2);assert.equal(g.phase,'question');assert.equal(v(g,2,b.token).me.active,false);assert.equal(v(g,2).totalEligible,1);
 assert.throws(()=>act(g,b.token,'answer',lookup(tile.id).answers[0],3));act(g,a.token,'answer',lookup(tile.id).answers[0],3);
 assert.equal(g.phase,'reveal');assert.equal(v(g,3).players[0].score,tile.points);
 leaveAutoGame(g,a.token,4);assert.equal(v(g,4).result.answers[0].points,tile.points);assert.equal(v(g,4).activeCount,0);
 const d=joinAutoGame(g,'Новый',5);advanceAutoGame(g,g.deadline);assert.equal(v(g,g.deadline-1,d.token).me.eligible,true);assert.equal(v(g,g.deadline-1).totalEligible,1);
});
