import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,joinGame,applyAction,viewGame} from '../worker/engine.mjs';
import {PACKS} from '../worker/questions.mjs';
const H='host-token',A='guest-aa';
const act=(g,action,data={},token=H,now=1000)=>applyAction(g,{action,...data},token,now);
function room(){const g=newGame(PACKS[0].id,H);joinGame(g,'Анна',A,'a');return g}
test('intermission is host-controlled, preserves board and no clock or auto-resume, allows new guests',()=>{
 const g=room();assert.throws(()=>act(g,'startintermission'));act(g,'start');act(g,'adjust',{playerId:'a',delta:100});
 const q=PACKS[0].categories[0].questions[0];act(g,'select',{questionId:q.id});assert.throws(()=>act(g,'startintermission'));act(g,'back');
 const {round,used,mixCursor,lastBonusAt}=g;
 assert.throws(()=>act(g,'startintermission',{},A));act(g,'startintermission');
 assert.equal(g.phase,'intermission');assert.equal(g.deadline,null);assert.equal(viewGame(g,A,100000000).phase,'intermission');assert.equal(viewGame(g,A,100000000).intermission.number,1);
 for(const action of ['startmini','startblitz','startmemory','startmajority','startcharades','nextmixed','select','open','finish','adjust','resume','pause','startintermission'])assert.throws(()=>act(g,action,{questionId:q.id}));
 for(const action of ['endintermission','nexttoast'])assert.throws(()=>act(g,action,{},A));
 joinGame(g,'Борис','guest-bb','b');assert.equal(g.players.length,2);
 act(g,'endintermission');assert.equal(g.phase,'board');assert.equal(viewGame(g,H).intermission,undefined);assert.equal(g.players[0].score,100);assert.deepEqual({round:g.round,used:g.used,mixCursor:g.mixCursor,lastBonusAt:g.lastBonusAt},{round,used,mixCursor,lastBonusAt});assert.throws(()=>act(g,'endintermission'));
});
test('twelve distinct prompts cycle, old rooms normalize, pause remembers current until reset',()=>{
 const g=room();delete g.toastIndex;act(g,'start');assert.throws(()=>act(g,'nexttoast'));act(g,'startintermission');const seen=new Set(),first=viewGame(g,H).intermission.prompt;
 for(let i=0;i<12;i++){const m=viewGame(g,A).intermission;assert.equal(m.total,12);assert.equal(m.number,i+1);assert.ok(m.prompt.length>10);seen.add(m.prompt);act(g,'nexttoast')}
 assert.equal(seen.size,12);assert.equal(viewGame(g,H).intermission.prompt,first);
 act(g,'nexttoast');act(g,'endintermission');act(g,'startintermission');assert.equal(viewGame(g,H).intermission.number,2);
 act(g,'reset');assert.equal(g.toastIndex,0);assert.equal(g.phase,'lobby');assert.equal(viewGame(g,H).intermission,undefined);
});
