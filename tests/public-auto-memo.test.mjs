import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {publicAutoEngine as E} from '../worker/public-auto-engine.mjs';
import {publicAutoApi} from '../worker/public-auto.mjs';
const {newAutoGame,joinAutoGame,startAutoGame,advanceAutoGame,applyAutoAction,viewAutoGame,pauseAutoGame,resumeAutoGame}=E;
const v=(g,now,t='')=>viewAutoGame(g,t,now);
function room(count=2,midnight=null){
 const g=newAutoGame(0),ps=Array.from({length:count},(_,i)=>joinAutoGame(g,'Игрок '+i,0));startAutoGame(g,0,5,false,midnight,'mini-only');
 for(const p of ps){if(g.phase!=='miniVote')break;applyAutoAction(g,{action:'minivote',phaseId:g.phaseId,value:'memo'},p.token,0)}
 assert.equal(g.mini.kind,'memo');return [g,ps];
}
function flip(g,p,index,now,flipId=v(g,now,p.token).mini.flipId,phaseId=g.phaseId){return applyAutoAction(g,{action:'memoflip',phaseId,value:index,flipId},p.token,now)}
const pairs=g=>Array.from({length:8},(_,id)=>g.mini.layout.reduce((a,x,i)=>x===id?[...a,i]:a,[]));
test('memo hides layout from TV/guests until individual flip, independent cards, mismatch lock and stale retries',()=>{
 const [g,[a,b]]=room();assert.equal(g.deadline,45000);assert.equal(v(g,0).mini.cards,undefined);assert.equal(v(g,0).mini.progress.every(p=>p.pairs===0),true);
 assert.equal(v(g,0,a.token).mini.cards.every(c=>c.face===null),true);
 assert.ok(!JSON.stringify(v(g,0)).includes('"layout"'));
 const [first,match]=pairs(g)[0],other=pairs(g)[1][0];flip(g,a,first,100,0);
 assert.equal(v(g,100,a.token).mini.cards[first].face,0);assert.equal(v(g,100,b.token).mini.cards[first].face,null);assert.equal(v(g,100).mini.cards,undefined);
 assert.throws(()=>flip(g,a,first,101));assert.throws(()=>flip(g,a,other,101,0));
 flip(g,a,other,200);assert.equal(v(g,200,a.token).mini.lockedUntil,1000);assert.equal(v(g,999,a.token).mini.cards.filter(c=>c.open).length,2);
 assert.throws(()=>flip(g,a,match,999));flip(g,b,first,300);assert.equal(v(g,300,b.token).mini.cards[first].face,0);
 assert.equal(v(g,1000,a.token).mini.cards.every(c=>c.face===null),true);assert.throws(()=>flip(g,a,other,1001,1));
 flip(g,a,first,1001);flip(g,a,match,1002);assert.equal(v(g,1002,a.token).mini.myPairs,1);assert.equal(v(g,1002,a.token).mini.cards[first].matched,true);assert.equal(v(g,1002,a.token).mini.cards[match].face,0);assert.equal(v(g,1002,b.token).mini.myPairs,0);assert.equal(v(g,1002).mini.progress[0].pairs,1);
 assert.throws(()=>flip(g,a,first,1003));const late=joinAutoGame(g,'Поздний',1004);assert.equal(v(g,1004,late.token).mini.cards,undefined);assert.throws(()=>flip(g,late,0,1004,0));
});
test('memo ranks only matched pairs at timeout, ties 300/200/100 and zero, no score before final',()=>{
 const [g,ps]=room(5),pp=pairs(g);for(const [p,n] of ps.map((p,i)=>[p,[3,3,2,1,0][i]])){for(let i=0;i<n;i++){flip(g,p,pp[i][0],1);flip(g,p,pp[i][1],1)}}
 assert.deepEqual(g.players.map(p=>p.score),[0,0,0,0,0]);const stale=g.phaseId;advanceAutoGame(g,45000);assert.equal(g.phase,'miniReveal');assert.equal(g.mini.layout,null);
 assert.deepEqual(v(g,45000).miniResult.answers.map(p=>[p.pairs,p.rank,p.points]),[[3,1,300],[3,1,300],[2,2,200],[1,3,100],[0,null,0]]);
 assert.equal(v(g,45000,ps[0].token).mini.cards,undefined);assert.throws(()=>flip(g,ps[0],0,45001,6,stale));assert.deepEqual(g.players.map(p=>p.score),[300,300,200,100,0]);
 advanceAutoGame(g,g.deadline);assert.equal(g.phase,'miniVote');assert.equal(v(g,53000).completedRounds,1);
});
test('manual pause freezes mismatch lock and hides open faces; resume preserves remaining time',()=>{
 const [g,[a]]=room(),pp=pairs(g);flip(g,a,pp[0][0],1000);flip(g,a,pp[1][0],1100);const stale=g.phaseId;
 pauseAutoGame(g,stale,1300,{token:a.token});const paused=v(g,9000,a.token);assert.equal(paused.remainingMs,43700);assert.equal(paused.mini.cards.every(c=>c.face===null),true);assert.equal(paused.mini.lockedUntil,null);
 assert.throws(()=>flip(g,a,2,9000,2,paused.phaseId));
 resumeAutoGame(g,g.phaseId,10000,{host:true});assert.equal(g.deadline,53700);assert.equal(v(g,10000,a.token).mini.lockedUntil,10600);assert.equal(v(g,10599,a.token).mini.cards.filter(c=>c.open).length,2);assert.equal(v(g,10600,a.token).mini.cards.filter(c=>c.open).length,0);
});
test('midnight freezes active elapsed mismatch lock and never reveals cards during show',()=>{
 const [g,[a]]=room(2,12000),pp=pairs(g);flip(g,a,pp[0][0],1800);flip(g,a,pp[1][0],1900);
 const show=v(g,3000,a.token);assert.equal(show.midnight.active,true);assert.equal(show.mini.cards.every(c=>c.face===null),true);
 const resumed=v(g,57000,a.token);assert.equal(resumed.midnight.done,true);assert.equal(resumed.deadline,100000);assert.equal(resumed.mini.lockedUntil,57700);assert.equal(v(g,57700,a.token).mini.cards.filter(c=>c.open).length,0);
});
test('public Memo HTTP route allows authorized flips only; CAS duplicate nonce accepted at most once',async()=>{
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../drizzle/0001_auto_rooms.sql',import.meta.url),'utf8'));
 const env={DB:{prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {async first(){return stmt.get(...args)??null},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}}}}}}}}};
 async function call(path,body,token='',now=0){const r=await publicAutoApi(new Request('https://game.test/auto-api/'+path,{method:body===undefined?'GET':'POST',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'content-type':'application/json',origin:'https://game.test'})},body:body===undefined?undefined:JSON.stringify(body)}),env,now);return {status:r.status,data:await r.json()}}
 const h=(await call('create',{})).data,a=(await call('join',{code:h.code,name:'Аня'})).data,b=(await call('join',{code:h.code,name:'Борис'})).data;
 const started=(await call('start',{code:h.code,mode:'mini-only'},h.hostToken)).data;
 await call('action',{code:h.code,action:'minivote',phaseId:started.phaseId,value:'memo'},a.token);const board=(await call('action',{code:h.code,action:'minivote',phaseId:started.phaseId,value:'memo'},b.token)).data;
 const action={code:h.code,action:'memoflip',phaseId:board.phaseId,value:0,flipId:0};assert.equal((await call('action',action,h.hostToken)).status,403);
 const race=await Promise.all([call('action',action,a.token,1),call('action',action,a.token,1)]);assert.equal(race.filter(x=>x.status===200).length,1);assert.equal(race.filter(x=>x.status===409).length,1);
 const own=(await call('state?code='+h.code,undefined,a.token,2)).data,other=(await call('state?code='+h.code,undefined,b.token,2)).data,screen=(await call('state?code='+h.code,undefined,h.hostToken,2)).data;
 assert.equal(own.mini.cards.filter(c=>c.open).length,1);assert.equal(other.mini.cards.every(c=>c.face===null),true);assert.equal(screen.mini.cards,undefined);assert.ok(!JSON.stringify(screen).includes('"layout"'));
 db.close();
});
