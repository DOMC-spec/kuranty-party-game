import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,joinGame,applyAction,viewGame} from '../worker/engine.mjs';
const H='host-token',A='guest-aa',B='guest-bb';
function room(){const g=newGame(undefined,H);joinGame(g,'Анна',A,'a');joinGame(g,'Борис',B,'b');applyAction(g,{action:'start'},H,0);return g}
const act=(g,action,now,data={},token=H)=>applyAction(g,{action,miniId:g.mini?.id,...data},token,now);
const mini=(g,t,token=A)=>viewGame(g,token,t).mini;
test('Memory: clocks, privacy, host scope and scoring',()=>{
 const g=room();act(g,'startmemory',0);
 for(const token of [A,B,H,'spectator']){const m=mini(g,0,token);assert.equal(m.kind,'memory');assert.equal(m.memoryPhase,'memorize');assert.ok([6,8].includes(m.memoryItems.length));assert.equal(m.memoryItems.length,new Set(m.memoryItems).size);assert.ok(!('options' in m||'answerIndex' in m));assert.equal(m.deadline,12000)}
 const words=mini(g,0).memoryItems;
 assert.throws(()=>act(g,'miniguess',1,{value:0},A));assert.throws(()=>act(g,'minireveal',1));assert.throws(()=>act(g,'memoryask',11999));
 act(g,'pause',1000);assert.ok(!mini(g,20000).memoryItems);assert.throws(()=>act(g,'memoryask',20000));act(g,'resume',20000);assert.deepEqual(mini(g,30999).memoryItems,words);assert.equal(mini(g,31000).memoryItems,undefined);
 assert.throws(()=>act(g,'memoryask',31000,{},A));assert.throws(()=>act(g,'memoryask',31000,{miniId:'stale'}));act(g,'memoryask',31000);
 const m=mini(g,31000);assert.equal(m.memoryPhase,'answer');assert.equal(m.deadline,51000);assert.equal(m.memoryItems,undefined);assert.equal(m.answerIndex,undefined);assert.equal(new Set(m.options).size,4);
 const index=m.options.indexOf(words[Number(m.prompt.match(/\d+/)[0])-1]);assert.notEqual(index,-1);
 assert.throws(()=>act(g,'memoryask',31001));assert.throws(()=>act(g,'miniguess',31002,{value:4},A));assert.throws(()=>act(g,'miniguess',31002,{value:0.1},A));act(g,'miniguess',31003,{value:index},A);
 assert.equal(mini(g,31003,A).myGuess,index);assert.ok(!('myGuess' in mini(g,31003,B)));assert.equal(mini(g,31003,H).results,undefined);
 assert.throws(()=>act(g,'minihostguess',51000,{playerId:'b',value:index}));act(g,'minihostguess',50999,{playerId:'b',value:(index+1)%4});act(g,'minireveal',51000);const result=mini(g,51000);assert.equal(result.answerIndex,index);assert.deepEqual(result.memoryItems,words);assert.deepEqual(result.results.map(r=>r.won),[true,false]);assert.deepEqual(g.players.map(p=>p.score),[200,0]);assert.throws(()=>act(g,'minireveal',51001));
});
test('Memory: all twenty distinct lists playable before repeat, old rooms, reset',()=>{
 const g=room();delete g.memoryUsed;const seen=new Set();let first;
 for(let i=0;i<21;i++){let t=i*50000;act(g,'startmemory',t);const key=mini(g,t).memoryItems.join(' ');if(!i)first=key;if(i===20)assert.equal(key,first);else assert.ok(!seen.has(key));seen.add(key);act(g,'memoryask',t+12000);act(g,'minireveal',t+12001);act(g,'miniback',t+12002)}
 assert.equal(seen.size,20);act(g,'reset',1100000);assert.deepEqual(g.memoryUsed,[]);
});
