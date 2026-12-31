import test from 'node:test';
import assert from 'node:assert/strict';
import {gameEffectKey,makeGameEffects,gameFxCss} from '../worker/game-fx.mjs';
import {page} from '../worker/page.mjs';
import {API_VERSION} from '../worker/engine.mjs';
import {readFileSync} from 'node:fs';
test('only authoritative outcomes launch celebration; guests and incorrect answers never trigger it',()=>{
 const state={phase:'revealed',questionInstance:7,result:{correct:true,playerId:'a'}};
 assert.match(gameEffectKey(state,'host','ABCDEF'),/correct:7:a/);
 assert.equal(gameEffectKey(state,'play','ABCDEF'),'');
 assert.equal(gameEffectKey({...state,result:{correct:false}},'screen'),'');
 assert.match(gameEffectKey({phase:'mini',mini:{id:'m',results:[{won:true}]}},'screen'),/bonus:m/);
 assert.equal(gameEffectKey({phase:'mini',mini:{id:'m',results:[{won:false}]}},'screen'),'');
 assert.match(gameEffectKey({phase:'finished',round:2,players:[{id:'a',score:200}]},'offline'),/finish:2:a:200/);
});
test('celebration does not replay a restored outcome, deduplicates poll updates and respects motion setting',()=>{
 let timer,removed=0,reduce=false;const children=[];
 function element(){return {dataset:{},style:{setProperty(){}},children:[],setAttribute(){},appendChild(e){this.children.push(e)},remove(){removed++}}}
 const doc={createElement:()=>element(),body:{dataset:{theme:'rose'},appendChild(e){children.push(e)}}};
 const win={matchMedia:()=>({matches:reduce}),setTimeout(f){timer=f;return 1},clearTimeout(){timer=null}};
 const fx=makeGameEffects(doc,win,gameEffectKey),correct={phase:'revealed',questionInstance:7,result:{correct:true,playerId:'a'}};
 assert.equal(fx.apply(correct,'host','room'),false,'reloading a revealed question must not replay celebration');fx.apply({phase:'board'},'host','room');assert.equal(fx.apply(correct,'host','room'),true);assert.equal(children[0].children.length,22);
 assert.equal(fx.apply({...correct,revision:33},'host','room'),false);
 timer();assert.equal(removed,1);
 fx.apply({phase:'board'},'host','room');assert.equal(fx.apply(correct,'host','room',false),false);
 fx.apply({phase:'board'},'host','room');reduce=true;assert.equal(fx.apply(correct,'host','room'),false);
 fx.apply({phase:'board'},'host','room');reduce=false;assert.equal(fx.apply({phase:'finished',round:1,players:[{id:'a',score:0}]},'host','room'),true);assert.equal(children[1].children.length,64);fx.clear();assert.equal(removed,2);
});
test('both builds embed the same helper and version update, and controls respect system reduced motion',()=>{
 assert.match(page,new RegExp('const clientVersion='+API_VERSION+';'));
 assert.ok(page.includes(gameFxCss));assert.match(page,/id="game-effects"/);
 const offline=readFileSync(new URL('../offline.html',import.meta.url),'utf8');assert.ok(offline.includes(gameFxCss));assert.match(offline,/id="game-effects"/);
 assert.match(gameFxCss,/prefers-reduced-motion:reduce/);
});
test('show intro plays only on actual start or next pack, survives repeated board poll and clears before timed question',()=>{
 let removed=0,timer,reduce=false;const layers=[];
 const element=()=>({dataset:{},children:[],style:{setProperty(){}},setAttribute(){},appendChild(e){this.children.push(e)},remove(){removed++}});
 const doc={createElement:element,body:{dataset:{theme:'rose'},appendChild(e){layers.push(e)}}};const win={matchMedia:()=>({matches:reduce}),setTimeout(f){timer=f;return 1},clearTimeout(){timer=null}};
 const fx=makeGameEffects(doc,win,gameEffectKey);const board={phase:'board',packTitle:'Свой набор'};
 assert.equal(fx.apply(board,'screen','A'),false);assert.equal(fx.apply({phase:'lobby'},'screen','A'),false);assert.equal(fx.apply(board,'screen','A'),true);assert.equal(layers[0].className,'game-intro');assert.equal(layers[0].dataset.theme,'rose');assert.equal(layers[0].children[0].children[1].textContent,'Свой набор');
 assert.equal(fx.apply({...board,revision:7},'screen','A'),false);assert.equal(removed,0);fx.apply({phase:'question'},'screen','A');assert.equal(removed,1);
 fx.apply({phase:'finished',players:[]},'screen','A');assert.equal(fx.apply(board,'screen','A'),true);assert.match(layers[1].children[0].children[0].textContent,/счёт сохранён/);timer();assert.equal(removed,2);
 fx.apply({phase:'lobby'},'screen','A');reduce=true;assert.equal(fx.apply(board,'screen','A'),false);fx.apply({phase:'lobby'},'screen','A');reduce=false;assert.equal(fx.apply(board,'screen','A',false),false);
 assert.equal(fx.apply({phase:'lobby'},'play','A'),false);assert.equal(fx.apply(board,'play','A'),false);assert.equal(layers.length,2);
});
