import test from 'node:test';import assert from 'node:assert/strict';
import {podiumGroups,podiumMarkup,podiumCss} from '../worker/podium.mjs';import {page} from '../worker/page.mjs';import {readFileSync} from 'node:fs';
test('podium follows competition rank: distinct top three, tied first skips second and negative scores still rank',()=>{
 const p=(name,score)=>({name,score});
 assert.deepEqual(podiumGroups([p('четвёртый',-90),p('третий',-50),p('первый',100),p('второй',0)]).map(x=>[x.rank,x.score]),[[1,100],[2,0],[3,-50]]);
 assert.deepEqual(podiumGroups([p('А',50),p('Б',50),p('В',-10),p('Г',-20)]),[{rank:1,score:50,names:['А','Б']},{rank:3,score:-10,names:['В']}]);
 assert.deepEqual(podiumGroups([p('A',1),p('B',0),p('C',0),p('D',-1)]).map(x=>[x.rank,x.names.length]),[[1,1],[2,2]]);
 assert.deepEqual(podiumGroups([]),[]);
});
test('podium escapes names, shows score and tie, caps long groups, requests no network',()=>{
 const players=Array.from({length:20},(_,i)=>({name:i===0?'<img onerror="x">':'Игрок '+i,score:11}));const markup=podiumMarkup(players,podiumGroups,3);
 assert.match(markup,/Победители/);assert.match(markup,/11 очков/);assert.match(markup,/и ещё 17/);assert.match(markup,/Делят место/);assert.match(markup,/&lt;img/);assert.doesNotMatch(markup,/<img|https?:/);assert.match(markup,/aria-label="Призовые места"/);
});
test('shared podium CSS and functions in both builds, mobile stacks by rank',()=>{
 const offline=readFileSync(new URL('../offline.html',import.meta.url),'utf8');assert.ok(offline.includes(podiumCss));assert.ok(page.includes(podiumCss));assert.match(offline,/podiumMarkup\(r,podiumGroups\)/);assert.match(page,/podium\(ps,groups/);assert.match(podiumCss,/@media\(max-width:680px\)/);
});
