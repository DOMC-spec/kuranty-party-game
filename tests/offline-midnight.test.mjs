import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {midnightPage} from '../worker/midnight.mjs';
const html=readFileSync(new URL('../offline.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function setup(){
  const nodes=Object.fromEntries(['#app','#fullscreen','#notice','#save-status','#midnight','#midnight-preview','#midnight-close','#midnight-overlay','#midnight-frame','header','#backup-panel','footer'].map(id=>[id,{innerHTML:'',value:'',style:{},hidden:id==='#midnight-overlay',inert:false,attributes:{},dataset:{},isConnected:true,addEventListener(){},setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},focus(){this.focused=true},querySelectorAll(){return []}}]));
  nodes['#midnight-frame'].contentWindow={frame:true};
  const events={},storage=new Map(),classes=new Set(),doc={documentElement:{setAttribute(){},classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k)}}},querySelector(s){return nodes[s]??null},activeElement:nodes['#midnight'],addEventListener(){}};
  const c=vm.createContext({document:doc,window:{addEventListener(n,f){events[n]=f}},console,setInterval(){},setTimeout(){},clearTimeout(){},assert,TextEncoder,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},confirm:()=>true});
  vm.runInContext(script,c);return {nodes,events,classes,run:s=>vm.runInContext(s,c)};
}
test('offline embeds the exact shared midnight page safely, with no external assets',()=>{
  const {run}=setup();assert.equal(run('MIDNIGHT_PAGE'),midnightPage);
  assert.equal((html.match(/<script>/g)||[]).length,1,'inner script is escaped in the outer HTML');
  assert.doesNotMatch(html,/<(?:script|link)[^>]+(?:src|href)=/i);
  assert.match(html,/id="midnight"/);assert.match(html,/id="midnight-preview"/);
  assert.match(html,/sandbox="allow-scripts"/);assert.doesNotMatch(html,/sandbox="[^"]*allow-same-origin/);
});
test('offline clock and rehearsal preserve current game, theme and focus; only own iframe can close',()=>{
  const {run,nodes,events,classes}=setup();
  run(`go('settings',{theme:'rose'});add('Анна');add('Борис');go('start')`);
  const before=run('JSON.stringify(g)');assert.equal(run('openMidnight(false)'),true);
  assert.equal(nodes['#midnight-overlay'].hidden,false);assert.equal(nodes['#midnight-overlay'].dataset.frameReady,'false');assert.equal(nodes['#app'].inert,true);assert.ok(classes.has('midnight-showing'));
  assert.match(nodes['#midnight-frame'].srcdoc,/<html[^>]+data-theme="rose"[^>]+data-preview="false"/);
  events.message({source:{unrelated:true},data:{type:'kuranty:midnight-ready'}});assert.equal(nodes['#midnight-overlay'].dataset.frameReady,'false');
  events.message({source:nodes['#midnight-frame'].contentWindow,data:{type:'kuranty:midnight-ready'}});assert.equal(nodes['#midnight-overlay'].dataset.frameReady,'true');assert.equal(nodes['#midnight-frame'].focused,true);
  events.message({source:{unrelated:true},data:{type:'kuranty:midnight-close'}});assert.equal(nodes['#midnight-overlay'].hidden,false);
  events.message({source:nodes['#midnight-frame'].contentWindow,data:{type:'kuranty:midnight-close'}});
  assert.equal(nodes['#midnight-overlay'].hidden,true);assert.equal(nodes['#midnight-overlay'].dataset.frameReady,'false');assert.equal(nodes['#app'].inert,false);assert.ok(!classes.has('midnight-showing'));assert.equal(nodes['#midnight-frame'].srcdoc,'<!doctype html><title></title>');assert.equal(run('JSON.stringify(g)'),before);assert.equal(nodes['#midnight'].focused,true);
  assert.equal(run('openMidnight(true)'),true);assert.match(nodes['#midnight-frame'].srcdoc,/data-preview="true"/);assert.equal(run('closeMidnight()'),true);assert.equal(run('JSON.stringify(g)'),before);
});
test('opening midnight during a timed quiz freezes remaining round time; closing never resets scores',()=>{
  const {run,nodes}=setup();run(`let fakeNow=1000000;Date.now=()=>fakeNow;add('Аня');add('Борис');go('start');go('select',{questionId:viewGame(g,host).board[0].questions[0].id});go('open');fakeNow+=5000`);
  assert.equal(run('g.deadline-fakeNow'),25000);assert.equal(run('openMidnight(true)'),true);assert.equal(run('g.phase'),'question');assert.equal(run('g.pausedRemainingMs'),25000);assert.equal(run('g.deadline'),null);
  run('fakeNow+=120000');assert.equal(run('closeMidnight()'),true);assert.equal(run('g.pausedRemainingMs'),25000);assert.equal(run('g.players.length'),2);assert.equal(nodes['#midnight-overlay'].hidden,true);
  run("go('resume',{questionId:g.questionId})");assert.equal(run('g.deadline-fakeNow'),25000);
});

test('standalone offline party keeps earned points, used questions and next-round timer through a rehearsal without network APIs',()=>{
 const {run,nodes,events}=setup();
 assert.equal(run('typeof fetch'), 'undefined');
 run(`let fakeNow=1000000;Date.now=()=>fakeNow;add('Аня');add('Борис');go('start');go('select',{questionId:viewGame(g,host).board[0].questions[0].id});go('open');go('hostbuzz',{playerId:g.players[0].id});go('judge');go('correct');go('back',{questionId:g.questionId});go('select',{questionId:viewGame(g,host).board[0].questions[1].id});go('open');fakeNow+=5000`);
 assert.equal(run('g.players[0].score'),100);
 assert.equal(run('viewGame(g,host).board[0].questions[0].used'),true);
 assert.equal(run('openMidnight(true)'),true);events.message({source:nodes['#midnight-frame'].contentWindow,data:{type:'kuranty:midnight-ready'}});
 run('fakeNow+=120000');events.message({source:nodes['#midnight-frame'].contentWindow,data:{type:'kuranty:midnight-close'}});
 assert.equal(run('g.players[0].score'),100);assert.equal(run('viewGame(g,host).board[0].questions[0].used'),true);assert.equal(run('g.pausedRemainingMs'),25000);
 run("go('resume',{questionId:g.questionId})");assert.equal(run('g.deadline-fakeNow'),25000);
});
