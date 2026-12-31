import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,joinGame,applyAction,viewGame,DomainError} from '../worker/engine.mjs';
import {PACKS} from '../worker/questions.mjs';
const pack=PACKS[0], q=pack.categories[0].questions[0], H='host-token',A='guest-a', B='guest-b';
function room(){const g=newGame(pack.id,H);joinGame(g,'Анна',A,'a');joinGame(g,'Борис',B,'b');return g}
const act=(g,action,data={},token=H,now=1000)=>applyAction(g,{action,...data},token,now);
function opened(){const g=room();act(g,'start');act(g,'select',{questionId:q.id});assert.equal(g.deadline,null);act(g,'open');return g}
const view=(g,token)=>viewGame(g,token,1000,'https://party.test/p','1234',9);
const fails=(fn,status)=>assert.throws(fn,e=>e instanceof DomainError&&e.status===status);
test('first buzz locks, answer alias scores only once, board consumes resolved question',()=>{
 const g=opened();act(g,'buzz',{questionId:q.id},A);fails(()=>act(g,'buzz',{questionId:q.id},B),409);
 act(g,'answer',{answer:' '+q.answers.at(-1).toUpperCase()+'! '},A);assert.equal(view(g).result.correct,true);
 assert.equal(g.players[0].score,q.points);fails(()=>act(g,'correct'),409);act(g,'back');assert.equal(g.phase,'board');
 fails(()=>act(g,'select',{questionId:q.id}),409);
});
test('unmatched answer is judged manually; private answer never leaks before completion',()=>{
 const g=opened();act(g,'buzz',{questionId:q.id},A);act(g,'answer',{answer:'может быть, утка'},A);
 assert.equal(g.phase,'judging');assert.equal(g.players[0].score,0);assert.equal(view(g,A).question.answer,undefined);
 assert.equal(view(g,H).question.answer,q.answers[0]);act(g,'wrong');assert.equal(g.players[0].score,-q.points);
 assert.ok(!JSON.stringify(view(g,A)).includes(q.explanation));act(g,'reopen');fails(()=>act(g,'buzz',{questionId:q.id},A),409);
 act(g,'hostbuzz',{playerId:'b'});act(g,'correct');assert.equal(view(g,B).result.answer,q.answers[0]);
});
test('server deadline wins at the exact boundary, host may still adjudicate oral answers',()=>{
 const g=opened(); const t=g.deadline;fails(()=>act(g,'buzz',{questionId:q.id},A,t),409);
 act(g,'hostbuzz',{playerId:'b'},H,t-1);fails(()=>act(g,'answer',{answer:q.answers[0]},B,g.deadline),409);act(g,'correct',{},H,t+90000);
 assert.equal(g.players[1].score,q.points);
});
test('guest cannot control host, mutate rivals, or see secrets through views',()=>{
 const g=opened();const v=JSON.stringify(view(g,A));for(const secret of [H,A,B,q.explanation])assert.ok(!v.includes(secret));
 fails(()=>act(g,'reveal',{},A),403);fails(()=>act(g,'buzz',{},'stranger'),403);act(g,'buzz',{questionId:q.id},A);
 fails(()=>act(g,'answer',{answer:q.answers[0]},B),403);assert.equal(view(g,A).me.id,'a');
});
test('late join, duplicate display name, 20-person cap, create and join input checks',()=>{
 const g=opened();assert.equal(joinGame(g,'  Катя  ','g3','3'),g);assert.equal(g.players[2].name,'Катя');
 fails(()=>joinGame(g,'катя','g4','4'),409);fails(()=>joinGame(g,'\u0000Kat','g4','4'),400);
 for(let i=4;i<=20;i++)joinGame(g,'Стол '+i,'guest-'+i,''+i);
 fails(()=>joinGame(g,'Запасной','guest-21','21'),409);assert.equal(g.players.length,20);
 fails(()=>newGame('bad',H),400);fails(()=>newGame(pack.id,''),400);
});
test('settings validate atomically; no-penalty play; revealing a retry finalizes and blocks rescoring',()=>{
 const g=room();act(g,'settings',{seconds:5,penalty:false,voice:false,targetQuestions:0,theme:'forest'});fails(()=>act(g,'settings',{seconds:90,penalty:'да'}),400);
 assert.deepEqual(g.settings,{seconds:5,penalty:false,voice:false,targetQuestions:0,theme:'forest'});act(g,'start');act(g,'select',{questionId:q.id});act(g,'open');
 assert.equal(g.deadline,6000);act(g,'buzz',{questionId:q.id},A);act(g,'wrong');assert.equal(g.players[0].score,0);assert.equal(view(g).result.canReopen,true);
 act(g,'reveal');assert.equal(view(g).question.answer,q.answers[0]);fails(()=>act(g,'reopen'),409);fails(()=>act(g,'wrong'),409);
});
test('after all players miss, reveal is final; stale question-specific action rejected without state change',()=>{
 const g=opened();act(g,'buzz',{questionId:q.id},A);act(g,'wrong');act(g,'reopen');act(g,'buzz',{questionId:q.id},B);act(g,'wrong');
 assert.equal(view(g).result.canReopen,false);assert.equal(view(g).result.answer,q.answers[0]);fails(()=>act(g,'reopen'),409);act(g,'back');
 const next=pack.categories[0].questions[1];act(g,'select',{questionId:next.id});act(g,'open');
 const snapshot=JSON.stringify(g);fails(()=>act(g,'buzz',{questionId:q.id},A),409);assert.equal(JSON.stringify(g),snapshot);
});
test('full pack automatically finishes; reset/newpack retain player credentials but clear old scores and slots',()=>{
 const g=room();act(g,'adjust',{playerId:'a',delta:100});act(g,'start');for(const c of pack.categories)for(const x of c.questions){act(g,'select',{questionId:x.id});act(g,'reveal');act(g,'back')}
 assert.equal(g.phase,'finished');assert.equal(g.players[0].score,100);fails(()=>joinGame(g,'Late','late','l'),409);
 fails(()=>act(g,'reset',{},A),403);act(g,'reset');assert.equal(g.phase,'lobby');assert.equal(g.players[0].score,0);assert.deepEqual(g.used,[]);assert.equal(view(g,A).me.id,'a');
 act(g,'newpack',{packId:PACKS[1].id});assert.equal(view(g).packTitle,PACKS[1].title);
});
test('view is inert, serializable, and mutation survives JSON persistence',()=>{
 const original=opened(),g=JSON.parse(JSON.stringify(original)),v=view(g,H);v.players[0].score=123;v.settings.seconds=5;v.excluded.push('a');v.board[0].questions[0].used=true;
 assert.equal(g.settings.seconds,30);assert.equal(g.players[0].score,0);assert.deepEqual(g.excluded,[]);assert.deepEqual(g.used,[]);
 const now=1100;act(g,'buzz',{questionId:q.id},A,now);assert.equal(g.deadline,now+30000);
 assert.equal(view(g,A).revision,9);assert.equal(view(g,A).isHost,false);assert.equal(view(g,H).isHost,true);
});
test('host can privately check a spoken answer without spoiling spectator or phone display',()=>{
 const g=opened();act(g,'hostbuzz',{playerId:'a'});act(g,'judge',{questionId:q.id});
 assert.equal(view(g,H).question.answer,q.answers[0]);assert.equal(view(g,A).question.answer,undefined);
 assert.ok(!JSON.stringify(view(g)).includes(q.explanation));act(g,'correct');assert.equal(g.players[0].score,q.points);
});
test('continuing with another pack preserves player identities, cumulative scores, statistics and round counter',()=>{
 const g=opened();act(g,'buzz',{questionId:q.id},A);act(g,'answer',{answer:q.answers[0]},A);
 act(g,'back');act(g,'finish');const old=g.round;const first=JSON.stringify(g.players);assert.equal(view(g).phase,'finished');
 fails(()=>act(g,'continuepack',{packId:PACKS[1].id},A),403);fails(()=>act(g,'continuepack',{packId:'unknown'}),400);
 assert.equal(JSON.stringify(g.players),first);assert.equal(g.phase,'finished');
 act(g,'continuepack',{packId:PACKS[1].id});assert.equal(g.phase,'board');assert.equal(g.packId,PACKS[1].id);
 assert.equal(JSON.stringify(g.players),first);assert.deepEqual(g.used,[]);assert.equal(g.round,old);
 assert.equal(view(g).question,null);assert.equal(view(g,A).me.id,'a');
 fails(()=>act(g,'continuepack',{packId:pack.id}),409);
 act(g,'select',{questionId:PACKS[1].categories[0].questions[0].id});assert.equal(g.round,old+1);
 act(g,'finish');act(g,'continuepack',{packId:PACKS[1].id});assert.equal(g.round,old+1);assert.equal(g.phase,'board');
});
test('removing a lobby player revokes their session, permits their name again and requires host access',()=>{
 const g=room();fails(()=>act(g,'removeplayer',{playerId:'a'},B),403);fails(()=>act(g,'removeplayer',{playerId:'unknown'}),400);
 assert.equal(view(g,A).me.id,'a');act(g,'removeplayer',{playerId:'a'});assert.equal(view(g,A).me,null);assert.equal(g.players.length,1);
 assert.equal(view(g,B).me.id,'b');joinGame(g,'Анна','guest-new','c');assert.equal(g.players.length,2);
 act(g,'start');fails(()=>act(g,'removeplayer',{playerId:'b'}),409);assert.equal(g.players.length,2);
 act(g,'select',{questionId:q.id});act(g,'open');fails(()=>act(g,'buzz',{questionId:q.id},A),403);
});
test('closest guess minigame is private, validates submissions and awards nearest ties only once',()=>{
 const g=room();act(g,'start');act(g,'startmini');const m=view(g,H).mini,id=m.id;
 assert.equal(view(g).phase,'mini');assert.equal(view(g).deadline,31000);assert.equal(m.target,undefined);assert.equal(m.results,undefined);
 const mirror=JSON.parse(JSON.stringify(g));act(mirror,'minireveal',{miniId:id});const target=view(mirror).mini.target;
 fails(()=>act(g,'miniguess',{miniId:'stale',value:1},A),409);
 for(const value of [null,'1',NaN,Infinity,1e12,0.1234])fails(()=>act(g,'miniguess',{miniId:id,value},A),400);
 fails(()=>act(g,'minihostguess',{miniId:id,playerId:'b',value:1},A),403);
 act(g,'miniguess',{miniId:id,value:target-0.123},A);assert.equal(view(g,A).mini.myGuess,target-0.123);assert.equal(view(g,B).mini.myGuess,undefined);assert.equal(view(g,H).mini.myGuess,undefined);
 const hidden=view(g,H).mini;assert.deepEqual(hidden.submittedIds,['a']);assert.equal(hidden.guessCount,1);assert.equal(hidden.target,undefined);assert.equal(hidden.results,undefined);assert.equal('guesses' in hidden,false);
 fails(()=>act(g,'minihostguess',{miniId:id,playerId:'a',value:2}),409);
 act(g,'minihostguess',{miniId:id,playerId:'b',value:target+0.123});fails(()=>act(g,'miniback',{miniId:id}),409);
 act(g,'minireveal',{miniId:id});const r=view(g).mini;assert.equal(r.target,target);assert.equal(r.deadline,null);assert.equal(view(g).deadline,null);assert.equal(r.results.length,2);
 assert.ok(r.results.every(p=>p.won&&p.distance===0.123));assert.deepEqual(g.players.map(p=>p.score),[300,300]);
 fails(()=>act(g,'minireveal',{miniId:id}),409);fails(()=>act(g,'miniguess',{miniId:id,value:target},A),409);
 act(g,'miniback',{miniId:id});assert.equal(view(g).mini,null);assert.equal(g.phase,'board');assert.deepEqual(g.used,[]);assert.deepEqual(g.players.map(p=>p.score),[300,300]);
});
test('minigame rejects expired and unauthorized guesses, accommodates late joiners, and safely reveals zero guesses',()=>{
 const g=room();act(g,'start');fails(()=>act(g,'startmini',{},A),403);act(g,'startmini');
 const id=view(g).mini.id,t=g.deadline;fails(()=>act(g,'startmini'),409);joinGame(g,'Кот','g3','c');
 assert.equal(view(g).mini.totalPlayers,3);fails(()=>act(g,'miniguess',{miniId:id,value:3},A,t),409);
 fails(()=>act(g,'minihostguess',{miniId:id,playerId:'c',value:2},H,t+1),409);fails(()=>act(g,'minireveal',{miniId:id},B),403);
 act(g,'minireveal',{miniId:id},H,t+1);assert.deepEqual(view(g).mini.results,[]);assert.ok(g.players.every(p=>p.score===0));act(g,'miniback',{miniId:id});
});
test('minigame tracks used prompts without repeating until exhaustion, survives old state, reset and pack continuation',()=>{
 const g=room();delete g.mini;delete g.miniCounter;delete g.miniUsed;act(g,'start');const seen=new Set(),ids=new Set();
 for(let i=0;i<21;i++){act(g,'startmini');const m=view(g).mini;assert.ok(!ids.has(m.id));ids.add(m.id);if(i<20){assert.ok(!seen.has(m.prompt));seen.add(m.prompt)}else assert.ok(seen.has(m.prompt));
 act(g,'minireveal',{miniId:m.id});act(g,'miniback',{miniId:m.id})}
 act(g,'finish');act(g,'continuepack',{packId:PACKS[1].id});assert.equal(view(g).mini,null);act(g,'startmini');const m=view(g).mini;
 act(g,'reset');assert.equal(view(g).mini,null);act(g,'start');act(g,'startmini');assert.notEqual(view(g).mini.id,m.id);fails(()=>act(g,'minireveal',{miniId:m.id}),409);
});
test('minigame ranks non-tied outliers last and leaves earlier quiz slots and points intact',()=>{
 const g=opened();act(g,'buzz',{questionId:q.id},A);act(g,'correct');act(g,'back');joinGame(g,'Вера','guest-c','c');
 act(g,'startmini');const id=view(g).mini.id;const mirror=JSON.parse(JSON.stringify(g));act(mirror,'minireveal',{miniId:id});const value=view(mirror).mini.target;
 act(g,'miniguess',{miniId:id,value:value+10},B);act(g,'miniguess',{miniId:id,value},'guest-c');act(g,'minihostguess',{miniId:id,playerId:'a',value:value-2});act(g,'minireveal',{miniId:id});
 const v=view(g);assert.deepEqual(v.mini.results.map(x=>[x.playerId,x.distance,x.won]),[['c',0,true],['a',2,false],['b',10,false]]);
 assert.deepEqual(v.players.map(x=>x.score),[q.points,0,300]);act(g,'miniback',{miniId:id});assert.deepEqual(g.used,[q.id]);fails(()=>act(g,'select',{questionId:q.id}),409);
});
test('blitz conceals correct choice and opponents, accepts one index, scores all correct by 200',()=>{
 const g=room();joinGame(g,'Вера','guest-c','c');act(g,'start');act(g,'startblitz');const m=view(g,H).mini,id=m.id;
 assert.equal(m.kind,'blitz');assert.equal(m.options.length,4);assert.equal(m.answerIndex,undefined);assert.equal(m.target,undefined);assert.equal(m.deadline,21000);
 const mirror=JSON.parse(JSON.stringify(g));act(mirror,'minireveal',{miniId:id});const answer=view(mirror).mini.answerIndex;const miss=(answer+1)%4;
 for(const value of [-1,4,0.5,'1',NaN,null])fails(()=>act(g,'miniguess',{miniId:id,value},A),400);
 act(g,'miniguess',{miniId:id,value:answer},A);act(g,'miniguess',{miniId:id,value:miss},B);
 assert.equal(view(g,A).mini.myGuess,answer);assert.equal(view(g,H).mini.myGuess,undefined);assert.equal(view(g,H).mini.results,undefined);assert.equal(view(g,B).mini.answerIndex,undefined);
 fails(()=>act(g,'miniguess',{miniId:id,value:answer},B),409);fails(()=>act(g,'minihostguess',{miniId:id,playerId:'c',value:answer},A),403);
 act(g,'minihostguess',{miniId:id,playerId:'c',value:answer});act(g,'minireveal',{miniId:id});const r=view(g).mini;
 assert.equal(r.answerIndex,answer);assert.equal(r.target,undefined);assert.equal(r.deadline,null);assert.equal(view(g).deadline,null);assert.deepEqual(g.players.map(p=>p.score),[200,0,200]);
 assert.ok(r.results.every(x=>x.label===m.options[x.guess]&&x.won===(x.guess===answer)));fails(()=>act(g,'minireveal',{miniId:id}),409);act(g,'miniback',{miniId:id});assert.equal(g.phase,'board');
});
test('blitz has independent non-repeating prompts, deadlines and old closest state remain compatible',()=>{
 const g=room();act(g,'settings',{seconds:5});act(g,'start');act(g,'startmini');delete g.mini.kind;assert.equal(view(g).mini.kind,'closest');const old=view(g).mini.id;act(g,'minireveal',{miniId:old});act(g,'miniback',{miniId:old});
 const seen=new Set();for(let i=0;i<21;i++){act(g,'startblitz');const m=view(g).mini;assert.equal(m.deadline,6000);assert.notEqual(m.id,old);if(i<20){assert.ok(!seen.has(m.prompt));seen.add(m.prompt)}else assert.ok(seen.has(m.prompt));
 fails(()=>act(g,'miniguess',{miniId:old,value:0},A),409);fails(()=>act(g,'miniguess',{miniId:m.id,value:0},A,m.deadline),409);act(g,'minireveal',{miniId:m.id});assert.deepEqual(view(g).mini.results,[]);act(g,'miniback',{miniId:m.id})}
 act(g,'startmini');assert.equal(view(g).mini.kind,'closest');assert.equal(g.miniUsed.length,2);
});
test('majority hides choices, awards unique plurality to all matching players without penalty',()=>{
 const g=room();joinGame(g,'Вера','guest-c','c');joinGame(g,'Глеб','guest-d','d');act(g,'settings',{seconds:5});act(g,'adjust',{playerId:'a',delta:100});act(g,'start');act(g,'startmajority');const m=view(g,H).mini,id=m.id;
 assert.equal(view(g).apiVersion,29);assert.equal(m.kind,'majority');assert.equal(m.options.length,4);assert.equal(m.deadline,31000);assert.equal(m.counts,undefined);assert.equal(m.winnerIndex,undefined);assert.equal(m.results,undefined);assert.equal(m.answerIndex,undefined);
 for(const value of [-1,4,0.5,'1',null])fails(()=>act(g,'miniguess',{miniId:id,value},A),400);
 act(g,'miniguess',{miniId:id,value:0},A);act(g,'miniguess',{miniId:id,value:0},B);assert.equal(view(g,A).mini.myGuess,0);assert.equal(view(g,H).mini.myGuess,undefined);assert.equal(view(g,H).mini.counts,undefined);assert.equal(view(g,'guest-c').mini.results,undefined);
 fails(()=>act(g,'miniguess',{miniId:id,value:1},A),409);fails(()=>act(g,'minihostguess',{miniId:id,playerId:'c',value:1},A),403);
 act(g,'miniguess',{miniId:id,value:2},'guest-c');act(g,'minihostguess',{miniId:id,playerId:'d',value:3});act(g,'minireveal',{miniId:id});const r=view(g).mini;
 assert.equal(r.winnerIndex,0);assert.deepEqual(r.counts,[2,0,1,1]);assert.equal(r.target,undefined);assert.equal(r.answerIndex,undefined);assert.equal(r.deadline,null);assert.equal(view(g).deadline,null);
 assert.deepEqual(g.players.map(p=>p.score),[250,150,0,0]);assert.ok(r.results.every(x=>x.label===m.options[x.guess]&&x.won===(x.guess===r.winnerIndex)));fails(()=>act(g,'minireveal',{miniId:id}),409);
 act(g,'miniback',{miniId:id});assert.equal(g.phase,'board');assert.equal(view(g).mini,null);
});
test('majority requires two players, handles tie and zero votes, rejects expired votes and accepts one valid vote',()=>{
 const g=room();act(g,'removeplayer',{playerId:'b'});act(g,'start');fails(()=>act(g,'startmajority'),409);joinGame(g,'Борис',B,'b');fails(()=>act(g,'startmajority',{},A),403);
 act(g,'startmajority');let id=view(g).mini.id;act(g,'miniguess',{miniId:id,value:1},A);act(g,'miniguess',{miniId:id,value:2},B);act(g,'minireveal',{miniId:id});assert.equal(view(g).mini.winnerIndex,null);assert.deepEqual(view(g).mini.counts,[0,1,1,0]);assert.ok(view(g).mini.results.every(x=>!x.won));assert.deepEqual(g.players.map(p=>p.score),[0,0]);act(g,'miniback',{miniId:id});
 act(g,'startmajority');id=view(g).mini.id;const t=g.deadline;fails(()=>act(g,'miniguess',{miniId:id,value:2},A,t),409);act(g,'minireveal',{miniId:id},H,t+1);assert.deepEqual(view(g).mini.counts,[0,0,0,0]);assert.equal(view(g).mini.winnerIndex,null);assert.deepEqual(view(g).mini.results,[]);act(g,'miniback',{miniId:id});
 act(g,'startmajority');const newId=view(g).mini.id;fails(()=>act(g,'miniguess',{miniId:id,value:3},A),409);act(g,'miniguess',{miniId:newId,value:3},A);act(g,'minireveal',{miniId:newId});assert.equal(view(g).mini.winnerIndex,3);assert.deepEqual(g.players.map(p=>p.score),[150,0]);
});
test('majority tracks a separate 20-prompt history in v4 rooms, including after reset and continuation',()=>{
 const g=room();delete g.majorityUsed;act(g,'start');const seen=new Set(),ids=new Set();for(let i=0;i<21;i++){act(g,'startmajority');const m=view(g).mini;assert.ok(!ids.has(m.id));ids.add(m.id);if(i<20){assert.ok(!seen.has(m.prompt));seen.add(m.prompt)}else assert.ok(seen.has(m.prompt));act(g,'minireveal',{miniId:m.id});act(g,'miniback',{miniId:m.id})}
 assert.equal(g.majorityUsed.length,1);act(g,'startblitz');assert.equal(view(g).mini.kind,'blitz');let id=view(g).mini.id;act(g,'minireveal',{miniId:id});act(g,'miniback',{miniId:id});assert.equal(g.blitzUsed.length,1);assert.equal(g.majorityUsed.length,1);
 act(g,'finish');act(g,'continuepack',{packId:PACKS[1].id});assert.equal(g.majorityUsed.length,1);act(g,'startmajority');assert.equal(g.majorityUsed.length,2);act(g,'reset');assert.deepEqual(g.majorityUsed,[]);assert.equal(view(g).mini,null);
});
test('punctuation-only exact aliases do not match arbitrary punctuation after normalization',()=>{
 const open=()=>{const g=newGame('feast',H);joinGame(g,'Анна',A,'a');act(g,'start');act(g,'select',{questionId:'feast-finaltoast-1'});act(g,'open');act(g,'buzz',{questionId:'feast-finaltoast-1'},A);return g};
 for(const answer of ['?','...','!!','?!']){const g=open();act(g,'answer',{answer},A);assert.equal(g.phase,'judging');assert.equal(g.players[0].score,0)}
 for(const answer of ['!','  !  ','ВОСКЛИЦАТЕЛЬНЫЙ ЗНАК!']){const g=open();act(g,'answer',{answer},A);assert.equal(g.phase,'revealed');assert.equal(view(g).result.correct,true);assert.ok(g.players[0].score>0)}
});
test('short game limit counts only quiz questions and carries forward without resetting scores',()=>{
 const g=room();delete g.settings.targetQuestions;assert.equal(view(g).settings.targetQuestions,0);
 for(const value of [3,26,-1,'5',null])fails(()=>act(g,'settings',{targetQuestions:value}),400);
 act(g,'settings',{targetQuestions:5});act(g,'start');const qs=pack.categories.flatMap(c=>c.questions);
 for(let i=0;i<5;i++){act(g,'select',{questionId:qs[i].id});if(i===0){act(g,'open');act(g,'hostbuzz',{playerId:'a'});act(g,'correct')}else act(g,'reveal');act(g,'back');
  assert.equal(g.phase,i===4?'finished':'board');if(i===3){act(g,'startmini');const miniId=view(g).mini.id;act(g,'minireveal',{miniId});act(g,'miniback',{miniId});assert.equal(g.used.length,4);assert.equal(g.phase,'board')}}
 assert.equal(g.used.length,5);const score=g.players[0].score;assert.ok(score>0);act(g,'continuepack',{packId:PACKS[1].id});assert.equal(g.phase,'board');assert.equal(g.settings.targetQuestions,5);assert.deepEqual(g.used,[]);assert.equal(g.players[0].score,score);
});
test('lowering limit on board concludes completed short game; changing other setting is atomic',()=>{
 const g=room();act(g,'start');for(const x of pack.categories[0].questions){act(g,'select',{questionId:x.id});act(g,'reveal');act(g,'back')}
 assert.equal(g.phase,'board');fails(()=>act(g,'settings',{targetQuestions:4,seconds:90}),400);assert.equal(g.settings.seconds,30);act(g,'settings',{targetQuestions:5});assert.equal(g.phase,'finished');assert.equal(g.used.length,5);
});
test('pause freezes exact time through disconnect, blocks submissions and resumes same question and answer timers',()=>{
 const g=opened();fails(()=>act(g,'pause',{},A,8000),403);act(g,'pause',{questionId:q.id},H,8000);assert.equal(view(g).paused,true);assert.equal(view(g).pausedRemainingMs,23000);assert.equal(view(g).deadline,null);assert.equal(g.phase,'question');
 fails(()=>act(g,'pause',{},H,50000),409);fails(()=>act(g,'open',{},H,50000),409);fails(()=>act(g,'buzz',{questionId:q.id},A,50000),409);fails(()=>act(g,'hostbuzz',{playerId:'a'},H,50000),409);
 const restored=JSON.parse(JSON.stringify(g));act(restored,'resume',{questionId:q.id},H,50000);assert.equal(view(restored).paused,false);assert.equal(view(restored).pausedRemainingMs,null);assert.equal(restored.deadline,73000);fails(()=>act(restored,'resume'),409);
 act(restored,'buzz',{questionId:q.id},A,72999);assert.equal(restored.deadline,102999);act(restored,'pause',{},H,73999);assert.equal(view(restored).pausedRemainingMs,29000);fails(()=>act(restored,'answer',{answer:q.answers[0]},A,100000),409);
 act(restored,'resume',{},H,200000);assert.equal(restored.deadline,229000);act(restored,'answer',{answer:q.answers[0]},A,228999);assert.equal(restored.phase,'revealed');assert.equal(view(restored).paused,false);assert.equal(restored.players[0].score,q.points);
});
test('pause cannot start before countdown or after expiry, and host manual actions clear it',()=>{
 const g=room();fails(()=>act(g,'pause'),409);act(g,'start');fails(()=>act(g,'pause'),409);act(g,'select',{questionId:q.id});fails(()=>act(g,'pause'),409);act(g,'open');fails(()=>act(g,'pause',{},H,g.deadline),409);
 act(g,'pause',{},H,1001);act(g,'reveal');assert.equal(view(g).paused,false);assert.equal(view(g).pausedRemainingMs,null);fails(()=>act(g,'resume'),409);
 const h=opened();act(h,'buzz',{questionId:q.id},A);act(h,'pause',{},H,1001);act(h,'judge');assert.equal(h.phase,'judging');assert.equal(view(h).paused,false);act(h,'correct');assert.equal(h.players[0].score,q.points);
 const retry=opened();act(retry,'buzz',{questionId:q.id},A);act(retry,'pause',{},H,1001);act(retry,'wrong');assert.equal(view(retry).paused,false);act(retry,'reopen',{},H,50000);assert.equal(retry.deadline,80000);assert.equal(view(retry).pausedRemainingMs,null);
});
test('all minigames pause both deadlines, protect vote input and can reveal directly while paused',()=>{
 const g=room();act(g,'start');for(const kind of ['startmini','startblitz','startmajority']){
  act(g,kind);const id=view(g).mini.id,t=g.deadline;act(g,'pause',{miniId:id},H,t-10000);assert.equal(view(g).pausedRemainingMs,10000);assert.equal(view(g).mini.deadline,null);assert.equal(view(g).deadline,null);
  fails(()=>act(g,'miniguess',{miniId:id,value:0},A,t+1),409);fails(()=>act(g,'minihostguess',{miniId:id,playerId:'a',value:0},H,t+1),409);fails(()=>act(g,'resume',{miniId:'stale'},H,t+1),409);
  act(g,'resume',{miniId:id},H,t+1000);assert.equal(g.deadline,t+11000);assert.equal(view(g).mini.deadline,t+11000);act(g,'miniguess',{miniId:id,value:0},A,t+2000);act(g,'pause',{miniId:id},H,t+3000);assert.equal(view(g).paused,true);
  act(g,'minireveal',{miniId:id});assert.equal(view(g).paused,false);assert.equal(view(g).pausedRemainingMs,null);assert.equal(view(g).mini.deadline,null);fails(()=>act(g,'resume',{miniId:id}),409);act(g,'miniback',{miniId:id});assert.equal(g.phase,'board');assert.deepEqual(g.used,[]);
 }
});
const customRows=['Ёлка | Первый семейный вопрос? | Секрет-А;Альфа | Пояснение-А','Угощения | Второй вопрос? | Секрет-Б','ЕЛКА | Третий вопрос? | Секрет-В | Пояснение-В'].join('\n');
test('custom pack stores private JSON per-room, groups categories, assigns points and preserves roster and score',()=>{
 const g=room();act(g,'adjust',{playerId:'a',delta:200});fails(()=>act(g,'custompack',{title:'Свой пакет',lines:customRows},A),403);act(g,'custompack',{title:'Свой пакет',lines:customRows});
 let v=view(g,H);assert.equal(v.apiVersion,29);assert.equal(v.packId,'custom');assert.equal(v.packTitle,'Свой пакет');assert.equal(v.phase,'lobby');assert.equal(v.players[0].score,200);assert.equal(v.players.length,2);assert.equal(v.board.length,2);assert.deepEqual(v.board[0].questions.map(q=>q.points),[100,200]);assert.deepEqual(v.board[1].questions.map(q=>q.points),[100]);
 for(const token of [H,A,undefined]){const pub=JSON.stringify(view(g,token));for(const privateText of ['Секрет-А','Альфа','Пояснение-А','Секрет-Б','Секрет-В','Пояснение-В','customPack'])assert.ok(!pub.includes(privateText))}
 const other=room();assert.notEqual(view(other).packId,'custom');fails(()=>act(other,'newpack',{packId:'custom'}),400);fails(()=>newGame('custom',H),400);act(other,'custompack',{title:'Свой пакет',lines:customRows});assert.deepEqual(view(other).board,v.board);
 const restored=JSON.parse(JSON.stringify(g));act(restored,'start');const first=v.board[0].questions[0];act(restored,'select',{questionId:first.id});assert.equal(view(restored,A).question.answer,undefined);assert.equal(view(restored,H).question.answer,undefined);act(restored,'open');act(restored,'buzz',{questionId:first.id},A);act(restored,'answer',{answer:'альфа'},A);
 assert.equal(view(restored).result.answer,'Секрет-А');assert.equal(view(restored).result.explanation,'Пояснение-А');assert.equal(restored.players[0].score,300);act(restored,'back');assert.equal(restored.phase,'board');fails(()=>act(restored,'custompack',{title:'Новый',lines:customRows}),409);
});
test('finished custom pack replacement keeps achievement and setting, invalidates old IDs, supports reset and built-in continuation',()=>{
 const g=room();act(g,'settings',{targetQuestions:5});act(g,'custompack',{title:'Первый',lines:'Раздел | Сколько? | Один'});const old=view(g).board[0].questions[0].id;act(g,'start');act(g,'select',{questionId:old});act(g,'open');act(g,'buzz',{questionId:old},A);act(g,'correct');act(g,'back');assert.equal(g.phase,'finished');assert.equal(g.players[0].correct,1);
 act(g,'custompack',{title:'Второй',lines:'Раздел | Проверка | Два'});let v=view(g);assert.equal(v.phase,'board');assert.equal(v.packTitle,'Второй');assert.equal(v.players[0].score,100);assert.equal(v.players[0].correct,1);assert.equal(v.settings.targetQuestions,5);const fresh=v.board[0].questions[0].id;assert.notEqual(fresh,old);fails(()=>act(g,'select',{questionId:old}),400);act(g,'select',{questionId:fresh});act(g,'reveal');act(g,'back');assert.equal(g.phase,'finished');
 act(g,'continuepack',{packId:PACKS[1].id});assert.equal(g.packId,PACKS[1].id);act(g,'finish');act(g,'continuepack',{packId:'custom'});assert.equal(g.packId,'custom');assert.equal(view(g).packTitle,'Второй');assert.equal(g.players[0].score,100);act(g,'reset');assert.equal(view(g).packTitle,'Второй');assert.equal(g.phase,'lobby');assert.equal(g.players[0].score,0);
});
test('custom validation rejects malformed, markup, oversized and overfull input atomically',()=>{
 const g=room();act(g,'custompack',{title:'Допустимый',lines:'Категория | Вопрос | Ответ'});const before=JSON.stringify(g);
 const invalid=[{title:''},{title:'а'.repeat(49)},{title:'<b>bad</b>'},{lines:''},{lines:123},{lines:'К | В'},{lines:'К | В | '},{lines:'К | В | А | Е | Л'},{lines:'К | <script> | A'},{lines:'К | В | <svg>'},{lines:'К | В | А | <b>'},{lines:'a'.repeat(6001)},{lines:'я'.repeat(3001)},{lines:Array.from({length:6},(_,i)=>'К'+i+' | В | А').join('\n')},{lines:Array.from({length:6},(_,i)=>'К | В'+i+' | А').join('\n')},{lines:Array.from({length:26},(_,i)=>'К'+(i%5)+' | В'+i+' | А').join('\n')},{lines:'К | В | a;b;c;d;e;f;g;h;i'}];
 for(const fields of invalid){fails(()=>act(g,'custompack',{title:'Новый',lines:'Категория | Вопрос | Ответ',...fields}),400);assert.equal(JSON.stringify(g),before)}
});
test('question instance rejects stale commands even when replaying identical question ID, legacy omission remains supported',()=>{
 const g=opened(),old=view(g).questionInstance;assert.ok(Number.isSafeInteger(old));const scope={questionId:q.id,questionInstance:old};
 act(g,'buzz',scope,A);act(g,'correct',scope);act(g,'back',scope);assert.equal(view(g).questionInstance,null);act(g,'finish');act(g,'continuepack',{packId:pack.id});act(g,'select',{questionId:q.id});const fresh=view(g).questionInstance;assert.ok(fresh>old);act(g,'open',{questionId:q.id,questionInstance:fresh});
 fails(()=>act(g,'buzz',scope,A),409);fails(()=>act(g,'back',scope),409);act(g,'buzz',{questionId:q.id,questionInstance:fresh},B);assert.equal(g.answererId,'b');
 fails(()=>act(g,'correct',scope),409);fails(()=>act(g,'answer',{...scope,answer:q.answers[0]},B),409);assert.equal(g.players[1].score,0);
 act(g,'correct',{questionId:q.id});assert.deepEqual(g.players.map(p=>p.score),[q.points,q.points]);
 act(g,'back',{questionId:q.id,questionInstance:fresh});assert.equal(view(g).questionInstance,null);
});
test('older persisted active state seeds monotonic instance before reset/newpack rather than reusing it',()=>{
 const older=opened();delete older.questionSerial;const start=view(older).questionInstance;assert.equal(start,older.round);const g=JSON.parse(JSON.stringify(older));
 act(g,'reset');assert.equal(view(g).questionInstance,null);act(g,'start');act(g,'select',{questionId:q.id});const resumed=view(g).questionInstance;assert.ok(resumed>start);
 act(g,'open',{questionId:q.id,questionInstance:resumed});fails(()=>act(g,'buzz',{questionId:q.id,questionInstance:start},A),409);act(g,'buzz',{questionId:q.id},A);act(g,'correct',{questionId:q.id,questionInstance:resumed});act(g,'back',{questionId:q.id,questionInstance:resumed});
 const q2=pack.categories[0].questions[1];act(g,'select',{questionId:q2.id});fails(()=>act(g,'back',{questionId:q.id,questionInstance:resumed}),409);assert.equal(g.questionId,q2.id);assert.equal(g.used.includes(q2.id),false);
 act(g,'finish');act(g,'newpack',{packId:pack.id});assert.equal(view(g).questionInstance,null);act(g,'start');act(g,'select',{questionId:q.id});assert.ok(view(g).questionInstance>resumed);
});
test('second answer attempt on the same question has a fresh instance, stale ruling cannot credit another player',()=>{
 const g=opened(),first={questionId:q.id,questionInstance:view(g).questionInstance};act(g,'buzz',first,A);act(g,'wrong',first);act(g,'reopen',first);const second={questionId:q.id,questionInstance:view(g).questionInstance};assert.ok(second.questionInstance>first.questionInstance);assert.equal(view(g).question.id,q.id);act(g,'buzz',second,B);fails(()=>act(g,'correct',first),409);act(g,'correct',second);assert.deepEqual(g.players.map(p=>p.score),[-q.points,q.points]);
});
test('charades secret visible only to actor and host, award is host-only, nonactor only, once even if paused',()=>{
 const g=room();joinGame(g,'Вера','guest-c','c');act(g,'settings',{seconds:5});act(g,'start');act(g,'startcharades');const m=view(g,H).mini,id=m.id;
 assert.equal(view(g).apiVersion,29);assert.equal(m.kind,'charades');assert.equal(m.actorId,'a');assert.equal(m.actorName,'Анна');assert.equal(m.deadline,46000);assert.ok(m.word);assert.equal(view(g,A).mini.word,m.word);assert.ok(!m.prompt.includes(m.word));assert.ok(!m.id.includes(m.word));
 for(const token of [undefined,B,'guest-c','not-a-token']){const p=view(g,token);assert.equal(p.mini.word,undefined);assert.equal(p.mini.winnerId,undefined);assert.equal(p.mini.results,undefined);assert.ok(!JSON.stringify(p).includes(m.word))}
 fails(()=>act(g,'charadesaward',{miniId:id,playerId:'b'},A),403);fails(()=>act(g,'charadesaward',{miniId:id,playerId:'a'}),400);fails(()=>act(g,'charadesaward',{miniId:id,playerId:'unknown'}),400);
 fails(()=>act(g,'miniguess',{miniId:id,value:0},B),409);fails(()=>act(g,'minihostguess',{miniId:id,playerId:'b',value:1}),409);assert.ok(g.players.every(p=>p.score===0));
 act(g,'pause',{miniId:id},H,3000);assert.equal(view(g).pausedRemainingMs,43000);act(g,'charadesaward',{miniId:id,playerId:'b'},H,60000);const r=view(g).mini;assert.equal(view(g).paused,false);assert.equal(view(g).deadline,null);assert.equal(r.deadline,null);assert.equal(r.word,m.word);assert.equal(r.winnerId,'b');assert.deepEqual(r.results.map(x=>[x.playerId,x.role,x.won,x.points]),[['a','actor',true,150],['b','guesser',true,150]]);assert.deepEqual(g.players.map(p=>p.score),[150,150,0]);
 fails(()=>act(g,'charadesaward',{miniId:id,playerId:'c'}),409);fails(()=>act(g,'minireveal',{miniId:id}),409);act(g,'miniback',{miniId:id});assert.equal(g.phase,'board');assert.deepEqual(g.used,[]);
});
test('charades rotates actors, requires two players, timeout reveal gives no bonus and late join enters rotation',()=>{
 const g=room();act(g,'removeplayer',{playerId:'b'});act(g,'start');fails(()=>act(g,'startcharades'),409);joinGame(g,'Борис',B,'b');joinGame(g,'Вера','guest-c','c');fails(()=>act(g,'startcharades',{},A),403);act(g,'startcharades');let m=view(g).mini;assert.equal(m.actorId,'a');act(g,'minireveal',{miniId:m.id},H,g.deadline+1);assert.equal(view(g).mini.winnerId,null);assert.ok(view(g).mini.word);assert.deepEqual(view(g).mini.results.map(x=>[x.role,x.won,x.points]),[['actor',false,0]]);assert.ok(g.players.every(p=>p.score===0));act(g,'miniback',{miniId:m.id});
 act(g,'startcharades');m=view(g).mini;assert.equal(m.actorId,'b');joinGame(g,'Дима','guest-d','d');assert.equal(view(g,'guest-d').mini.word,undefined);act(g,'minireveal',{miniId:m.id});act(g,'miniback',{miniId:m.id});act(g,'finish');act(g,'continuepack',{packId:PACKS[1].id});act(g,'startcharades');m=view(g).mini;assert.equal(m.actorId,'c');act(g,'minireveal',{miniId:m.id});act(g,'miniback',{miniId:m.id});act(g,'startcharades');assert.equal(view(g).mini.actorId,'d');act(g,'reset');assert.deepEqual(g.charadesUsed,[]);act(g,'start');act(g,'startcharades');assert.equal(view(g).mini.actorId,'a');
});
test('charades uses 30 unique hidden words before cycling; separate kind history, stale mini IDs and legacy state supported',()=>{
 const g=room();delete g.charadesUsed;delete g.charadesLastActorId;act(g,'start');const seen=new Set(),ids=new Set();for(let i=0;i<31;i++){act(g,'startcharades');const m=view(g,H).mini;assert.ok(!ids.has(m.id));ids.add(m.id);assert.equal(m.actorId,i%2===0?'a':'b');if(i<30){assert.ok(!seen.has(m.word));seen.add(m.word)}else assert.ok(seen.has(m.word));assert.equal(view(g).mini.word,undefined);act(g,'minireveal',{miniId:m.id});act(g,'miniback',{miniId:m.id})}
 assert.equal(seen.size,30);assert.equal(g.charadesUsed.length,1);act(g,'startmajority');const other=view(g).mini.id;fails(()=>act(g,'charadesaward',{miniId:other,playerId:'b'}),409);act(g,'minireveal',{miniId:other});act(g,'miniback',{miniId:other});assert.equal(g.majorityUsed.length,1);assert.equal(g.charadesUsed.length,1);
 act(g,'startcharades');fails(()=>act(g,'charadesaward',{miniId:ids.values().next().value,playerId:'a'}),409);
});
function playMixedQuestion(g,fields={seed:0}){const prev=view(g).questionInstance;act(g,'nextmixed',fields);const v=view(g);assert.equal(v.phase,'question');assert.equal(v.deadline,null);assert.equal(v.question.answer,undefined);assert.ok(v.questionInstance>=(prev??0));const id=v.question.id;assert.equal(g.used.includes(id),false);act(g,'reveal',{questionId:id,questionInstance:v.questionInstance});act(g,'back',{questionId:id,questionInstance:v.questionInstance});return id}
test('mixed mode plays three unused normal questions then one bonus, cycles all five and never auto-judges',()=>{
 const g=room();delete g.lastBonusAt;delete g.mixCursor;act(g,'start');assert.equal(view(g).apiVersion,29);assert.equal(view(g).lastBonusAt,0);assert.equal(view(g).mixCursor,0);assert.equal(view(g).mixed.nextBonusKind,'closest');const seen=new Set();
 for(const kind of ['closest','blitz','majority','charades','memory']){for(let i=0;i<3;i++){assert.equal(view(g).mixed.bonusDue,false);const id=playMixedQuestion(g);assert.ok(!seen.has(id));seen.add(id)}let v=view(g);assert.equal(v.mixed.sinceBonus,3);assert.equal(v.mixed.bonusDue,true);assert.equal(v.mixed.nextBonusKind,kind);act(g,'nextmixed',{seed:55});v=view(g);assert.equal(v.phase,'mini');assert.equal(v.mini.kind,kind);assert.equal(v.mini.results,undefined);assert.equal(v.lastBonusAt,seen.size);assert.equal(v.mixed.sinceBonus,0);if(kind==='memory')act(g,'memoryask',{miniId:v.mini.id},H,g.deadline);act(g,'minireveal',{miniId:v.mini.id});act(g,'miniback',{miniId:v.mini.id});assert.equal(g.used.length,seen.size)}
 assert.equal(seen.size,15);assert.equal(view(g).mixCursor,0);assert.equal(view(g).mixed.nextBonusKind,'closest');assert.ok(g.players.every(p=>p.score===0));
});
test('mix selects deterministically by optional uint32 seed and preserves scope; solo skips majority and charades',()=>{
 const g=room(),other=room();act(g,'start');act(other,'start');for(const seed of [-1,0x100000000,0.5,'1',null])fails(()=>act(g,'nextmixed',{seed}),400);fails(()=>act(g,'nextmixed',{seed:1},A),403);
 assert.equal(playMixedQuestion(g,{seed:0xffffffff}),playMixedQuestion(other,{seed:0xffffffff}));assert.equal(playMixedQuestion(g,{}),playMixedQuestion(other,{}));
 const solo=room();act(solo,'removeplayer',{playerId:'b'});act(solo,'start');for(const kind of ['closest','blitz','memory','closest']){for(let i=0;i<3;i++)playMixedQuestion(solo);assert.equal(view(solo).mixed.nextBonusKind,kind);act(solo,'nextmixed');const m=view(solo).mini;assert.equal(m.kind,kind);if(kind==='memory')act(solo,'memoryask',{miniId:m.id},H,solo.deadline);act(solo,'minireveal',{miniId:m.id});act(solo,'miniback',{miniId:m.id})}
});
test('manual bonus resets mixed baseline without advancing cursor, short game respects cap and new packs reset cadence',()=>{
 const g=room();act(g,'settings',{targetQuestions:5});act(g,'start');playMixedQuestion(g);playMixedQuestion(g);act(g,'startcharades');let m=view(g).mini;assert.equal(view(g).lastBonusAt,2);assert.equal(view(g).mixCursor,0);act(g,'minireveal',{miniId:m.id});act(g,'miniback',{miniId:m.id});
 for(let i=0;i<3;i++){assert.equal(view(g).mixed.bonusDue,false);playMixedQuestion(g)}assert.equal(g.phase,'finished');assert.equal(g.used.length,5);fails(()=>act(g,'nextmixed'),409);
 act(g,'continuepack',{packId:PACKS[1].id});assert.equal(view(g).lastBonusAt,0);assert.equal(view(g).mixCursor,0);assert.equal(view(g).mixed.sinceBonus,0);assert.equal(view(g).settings.targetQuestions,5);
 act(g,'finish');act(g,'custompack',{title:'Свой короткий',lines:'Раздел | Сколько? | Один'});assert.equal(view(g).lastBonusAt,0);assert.equal(view(g).mixCursor,0);playMixedQuestion(g);assert.equal(g.phase,'finished');assert.equal(g.used.length,1);
 act(g,'reset');assert.equal(view(g).lastBonusAt,0);assert.equal(view(g).mixCursor,0);assert.equal(view(g).mixed.sinceBonus,0);
});
test('host player key rotation is atomic, unique and preserves identity, score, stats and other bearer',()=>{
 const g=opened();act(g,'buzz',{questionId:q.id},A);act(g,'correct');act(g,'back');const before=JSON.parse(JSON.stringify(g));
 fails(()=>act(g,'reissueplayer',{playerId:'a',newToken:'fresh'},A),403);for(const newToken of ['',H,A,B,null])fails(()=>act(g,'reissueplayer',{playerId:'a',newToken}),400);fails(()=>act(g,'reissueplayer',{playerId:'unknown',newToken:'fresh'}),400);assert.deepEqual(g,before);
 act(g,'reissueplayer',{playerId:'a',newToken:'fresh'});assert.deepEqual(g.players[0],{...before.players[0],token:'fresh'});assert.deepEqual(g.players[1],before.players[1]);assert.equal(view(g,A).me,null);assert.equal(view(g,'fresh').me.id,'a');assert.equal(view(g,B).me.id,'b');assert.equal(view(g,H).apiVersion,29);
 for(const token of [A,B,'fresh',H,undefined]){const p=JSON.stringify(view(g,token));assert.ok(!p.includes('fresh'));assert.ok(!p.includes(H));assert.ok(!p.includes(A));assert.ok(!p.includes(B));assert.ok(!p.includes('recoveryKey'))}
 const next=pack.categories[0].questions[1];act(g,'select',{questionId:next.id});act(g,'open');fails(()=>act(g,'reissueplayer',{playerId:'a',newToken:'fresh-2'}),409);fails(()=>act(g,'buzz',{questionId:next.id},A),403);act(g,'buzz',{questionId:next.id},'fresh');act(g,'correct');act(g,'back');act(g,'finish');act(g,'reissueplayer',{playerId:'a',newToken:'fresh-2'});assert.equal(view(g,'fresh').me,null);assert.equal(view(g,'fresh-2').me.id,'a');assert.equal(g.players[0].correct,2);assert.equal(g.players[0].score,q.points+next.points);
});
test('lobby recovery allowed, active and revealed minigames cannot rotate player key',()=>{
 const g=room();act(g,'reissueplayer',{playerId:'a',newToken:'new-a'});assert.equal(view(g,A).me,null);act(g,'start');act(g,'startcharades');const miniId=view(g).mini.id;
 fails(()=>act(g,'reissueplayer',{playerId:'a',newToken:'unused'}),409);act(g,'minireveal',{miniId});fails(()=>act(g,'reissueplayer',{playerId:'a',newToken:'unused'}),409);act(g,'miniback',{miniId});act(g,'reissueplayer',{playerId:'a',newToken:'newest-a'});assert.equal(view(g,'new-a').me,null);assert.equal(view(g,'newest-a').me.id,'a');
});
function tiedRoom(){const g=room();joinGame(g,'Вера','guest-c','c');act(g,'settings',{seconds:5});act(g,'adjust',{playerId:'a',delta:200});act(g,'adjust',{playerId:'b',delta:200});act(g,'adjust',{playerId:'c',delta:50});act(g,'start');act(g,'select',{questionId:q.id});act(g,'reveal');act(g,'back');act(g,'startmini');const miniId=view(g).mini.id;act(g,'minireveal',{miniId});act(g,'miniback',{miniId});act(g,'finish');return g}
test('superfinal restricts tied leaders, ties award 100 each, repeat determines winner without spending normal questions or mix cadence',()=>{
 const g=tiedRoom(),used=[...g.used],baseline=g.lastBonusAt,cursor=g.mixCursor;assert.equal(g.phase,'finished');fails(()=>act(g,'starttiebreak',{},A),403);act(g,'starttiebreak');const m=view(g,H).mini,id=m.id;
 assert.equal(view(g).apiVersion,29);assert.equal(m.kind,'tiebreak');assert.equal(m.title,'Суперфинал');assert.equal(m.deadline,31000);assert.equal(m.returnPhase,'finished');assert.deepEqual(m.eligibleIds,['a','b']);assert.equal(m.totalPlayers,2);assert.equal(m.target,undefined);assert.equal(m.results,undefined);assert.equal(m.explanation,undefined);
 fails(()=>act(g,'miniguess',{miniId:id,value:1},'guest-c'),403);fails(()=>act(g,'minihostguess',{miniId:id,playerId:'c',value:1}),403);fails(()=>joinGame(g,'Новый','late','d'),409);
 const mirror=JSON.parse(JSON.stringify(g));act(mirror,'minireveal',{miniId:id});const target=view(mirror).mini.target;act(g,'miniguess',{miniId:id,value:target-0.1},A);act(g,'minihostguess',{miniId:id,playerId:'b',value:target+0.1});assert.equal(view(g,'guest-c').mini.target,undefined);assert.equal(view(g,A).mini.myGuess,target-0.1);assert.equal(view(g,B).mini.myGuess,target+0.1);
 act(g,'minireveal',{miniId:id});const v=view(g);assert.equal(v.mini.target,target);assert.ok(v.mini.results.every(r=>r.won&&r.distance===0.1));assert.deepEqual(g.players.map(p=>p.score),[300,300,50]);fails(()=>act(g,'minireveal',{miniId:id}),409);act(g,'miniback',{miniId:id});assert.equal(g.phase,'finished');assert.deepEqual(g.used,used);assert.equal(g.lastBonusAt,baseline);assert.equal(g.mixCursor,cursor);
 act(g,'starttiebreak');const next=view(g).mini.id,copy=JSON.parse(JSON.stringify(g));act(copy,'minireveal',{miniId:next});const target2=view(copy).mini.target;act(g,'miniguess',{miniId:next,value:target2},A);act(g,'miniguess',{miniId:next,value:target2+10},B);act(g,'minireveal',{miniId:next});act(g,'miniback',{miniId:next});assert.deepEqual(g.players.map(p=>p.score),[400,300,50]);fails(()=>act(g,'starttiebreak'),409);
});
test('superfinal needs tied first place in finished, has separate 15-question history, zero votes never score',()=>{
 const g=room();delete g.tiebreakUsed;act(g,'adjust',{playerId:'a',delta:-100});act(g,'adjust',{playerId:'b',delta:-100});act(g,'start');fails(()=>act(g,'starttiebreak'),409);act(g,'finish');const seen=new Set(),ids=new Set();for(let i=0;i<16;i++){act(g,'starttiebreak');const m=view(g).mini;assert.ok(!ids.has(m.id));ids.add(m.id);if(i<15){assert.ok(!seen.has(m.prompt));seen.add(m.prompt)}else assert.ok(seen.has(m.prompt));fails(()=>joinGame(g,'Новый','newcomer','new'),409);act(g,'minireveal',{miniId:m.id});assert.deepEqual(view(g).mini.results,[]);act(g,'miniback',{miniId:m.id});assert.equal(g.phase,'finished');assert.deepEqual(g.players.map(p=>p.score),[-100,-100])}assert.equal(g.tiebreakUsed.length,1);assert.deepEqual(g.miniUsed,[]);assert.equal(g.lastBonusAt,0);assert.equal(g.mixCursor,0);
 act(g,'reset');assert.deepEqual(g.tiebreakUsed,[]);act(g,'removeplayer',{playerId:'b'});act(g,'start');act(g,'finish');fails(()=>act(g,'starttiebreak'),409);
});
test('superfinal pause/resume retains eligible guesses, rejects expired votes, returns finished',()=>{
 const g=tiedRoom();act(g,'starttiebreak');const id=view(g).mini.id;act(g,'miniguess',{miniId:id,value:1},A,1001);act(g,'pause',{miniId:id},H,11000);assert.equal(view(g).pausedRemainingMs,20000);assert.equal(view(g).mini.deadline,null);fails(()=>act(g,'miniguess',{miniId:id,value:2},B,50000),409);act(g,'resume',{miniId:id},H,100000);assert.equal(g.deadline,120000);assert.equal(view(g).mini.deadline,120000);fails(()=>act(g,'miniguess',{miniId:id,value:2},B,120000),409);act(g,'minireveal',{miniId:id},H,120001);assert.equal(view(g).paused,false);assert.equal(view(g).mini.results.length,1);assert.equal(g.players[0].score,300);act(g,'miniback',{miniId:id});assert.equal(g.phase,'finished');
});
test('host rename shares join normalization and duplicate checks; invalid attempts leave state untouched',()=>{
 const g=room();joinGame(g,'Фёдор','guest-c','c');joinGame(g,'Ａlex','guest-d','d');const before=JSON.stringify(g);
 fails(()=>act(g,'renameplayer',{playerId:'a',name:'Другое'},A),403);for(const name of ['','   ','я'.repeat(25),'\u0000Kat','\u2066Kat',123,null])fails(()=>act(g,'renameplayer',{playerId:'a',name}),400);
 for(const name of ['борис','  ФЕДОР  ','alex'])fails(()=>act(g,'renameplayer',{playerId:'a',name}),409);fails(()=>act(g,'renameplayer',{playerId:'unknown',name:'Новое'}),400);assert.equal(JSON.stringify(g),before);
 act(g,'renameplayer',{playerId:'a',name:'  АННА  '});assert.equal(view(g,A).me.name,'АННА');act(g,'renameplayer',{playerId:'a',name:'  Е\u0308лка   Команда '});assert.equal(view(g,A).me.name,'Ёлка Команда');assert.equal(view(g,A).me.id,'a');assert.equal(view(g,B).me.name,'Борис');assert.equal(view(g,H).apiVersion,29);
 fails(()=>joinGame(g,'елка команда','new-token','new-id'),409);
});
test('rename preserves old token, score, stats and ID, late board join does not reset existing scores; active phases rejected',()=>{
 const g=opened();act(g,'buzz',{questionId:q.id},A);act(g,'correct');fails(()=>act(g,'renameplayer',{playerId:'a',name:'Новое'}),409);act(g,'back');const before={...g.players[0]};act(g,'renameplayer',{playerId:'a',name:'Новая Анна'});assert.deepEqual(g.players[0],{...before,name:'Новая Анна'});assert.equal(view(g,A).me.id,'a');
 joinGame(g,'Поздний гость','late','c');assert.equal(g.players[2].score,0);assert.deepEqual(g.players[0],{...before,name:'Новая Анна'});assert.equal(g.phase,'board');
 const next=pack.categories[0].questions[1];act(g,'select',{questionId:next.id});fails(()=>act(g,'renameplayer',{playerId:'a',name:'Нельзя'}),409);act(g,'open');act(g,'buzz',{questionId:next.id},A);fails(()=>act(g,'renameplayer',{playerId:'a',name:'Нельзя'}),409);act(g,'correct');act(g,'back');
 act(g,'startmini');const miniId=view(g).mini.id;fails(()=>act(g,'renameplayer',{playerId:'a',name:'Нельзя'}),409);act(g,'minireveal',{miniId});fails(()=>act(g,'renameplayer',{playerId:'a',name:'Нельзя'}),409);act(g,'miniback',{miniId});act(g,'finish');act(g,'renameplayer',{playerId:'a',name:'Анна-победитель'});assert.equal(view(g,A).me.name,'Анна-победитель');assert.equal(g.players[0].score,q.points+next.points);assert.equal(g.players[0].correct,2);assert.equal(g.players[0].buzzes,2);
});
test('theme defaults forest in old rooms, validates atomically, persists across pack/reset without gameplay change',()=>{
 const g=room();assert.equal(view(g).settings.theme,'forest');delete g.settings.theme;assert.equal(view(g,A).settings.theme,'forest');assert.equal(view(g).apiVersion,29);
 const old=JSON.stringify(g);for(const theme of ['blue','FOREST','',null,1,{}])fails(()=>act(g,'settings',{theme,seconds:90,penalty:false}),400);assert.equal(JSON.stringify(g),old);fails(()=>act(g,'settings',{theme:'rose'},A),403);
 act(g,'settings',{theme:'rose'});assert.equal(view(g).settings.theme,'rose');assert.equal(g.settings.seconds,30);act(g,'newpack',{packId:PACKS[1].id});assert.equal(view(g).settings.theme,'rose');act(g,'custompack',{title:'Свой вопрос',lines:'Раздел | Вопрос | Ответ'});assert.equal(view(g).settings.theme,'rose');act(g,'start');const id=view(g).board[0].questions[0].id;act(g,'select',{questionId:id});fails(()=>act(g,'settings',{theme:'forest'}),409);act(g,'reveal');act(g,'back');assert.equal(g.phase,'finished');assert.equal(view(g).settings.theme,'rose');act(g,'continuepack',{packId:pack.id});assert.equal(view(g).settings.theme,'rose');act(g,'reset');assert.equal(view(g).settings.theme,'rose');act(g,'settings',{theme:'forest'});assert.equal(view(g).settings.theme,'forest');
});
