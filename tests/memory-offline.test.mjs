import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html=readFileSync(new URL('../offline.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function setup(){
  const nodes=Object.fromEntries(['#app','#fullscreen','#notice','#save-status','#midnight','#midnight-preview','#midnight-close','#midnight-overlay','#midnight-frame','header','#backup-panel','footer'].map(id=>[id,{innerHTML:'',value:'',style:{},hidden:id==='#midnight-overlay',inert:false,attributes:{},dataset:{},isConnected:true,addEventListener(){},setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},focus(){this.focused=true},querySelectorAll(){return []}}]));
  nodes['#midnight-frame'].contentWindow={frame:true};
  const events={},storage=new Map(),classes=new Set(),doc={documentElement:{setAttribute(){},classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k)}}},querySelector(s){return nodes[s]??null},activeElement:nodes['#midnight'],addEventListener(){}};
  const c=vm.createContext({document:doc,window:{addEventListener(n,f){events[n]=f}},console,setInterval(){},setTimeout(){},clearTimeout(){},assert,TextEncoder,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},confirm:()=>true});
  vm.runInContext(script,c);return {nodes,events,classes,run:s=>vm.runInContext(s,c)};
}

test('Память: 12 секунд даже без таймера, скрытие на паузе и при истечении, тайный номер и возврат',()=>{
 const {run,nodes}=setup();
 run("let now=1000000;Date.now=()=>now;timed=false;add('Аня');add('Юра');go('start')");
 assert.match(nodes['#app'].innerHTML,/data-action="startmemory"/);
 assert.equal(run("go('startmemory')"),true);
 const word=run('viewGame(g,host).mini.memoryItems[0]');
 assert.ok(nodes['#app'].innerHTML.includes(word));assert.equal(run('g.deadline-now'),12000);
 run("go('pause',{miniId:g.mini.id})");assert.ok(!nodes['#app'].innerHTML.includes(word));
 run("now+=5000;go('resume',{miniId:g.mini.id})");
 Object.assign(nodes,{'#timer':{style:{}},'#memory-grid':{textContent:word},'#memory-ask':{disabled:true},'#memory-status':{}});
 run("now+=12000;clock()");assert.equal(nodes['#memory-grid'].textContent,'');assert.equal(nodes['#memory-ask'].disabled,false);
 assert.equal(run("go('memoryask',{miniId:g.mini.id})"),true);assert.equal(run('g.deadline-now'),20000);
 assert.match(nodes['#app'].innerHTML,/type="password"/);assert.match(nodes['#app'].innerHTML,/Тайный номер 1–4/);
 const correct=run("miniBank('memory').find(q=>q.id===g.mini.questionId).answerIndex");
 nodes['#mini-player']={value:run('g.players[0].id')};nodes['#mini-value']={value:String(correct+1),focus(){}};
 assert.equal(run('submitMiniForm({dataset:{mini:g.mini.id}})'),true);assert.match(nodes['#app'].innerHTML,/1 из 2/);
 assert.equal(run("go('minireveal',{miniId:g.mini.id})"),true);assert.equal(run('g.players[0].score'),200);assert.ok(nodes['#app'].innerHTML.includes(word));assert.equal(run("go('miniback',{miniId:g.mini.id})"),true);assert.equal(run('g.phase'),'board');
});
