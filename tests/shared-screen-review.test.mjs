import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {page} from '../worker/page.mjs';
import {readFileSync} from 'node:fs';
test('one-screen host explicitly opens answer, phone host sees it, TV and guests never receive a private review',()=>{
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},question};');
 const nodes=new Map(),storage=new Map();
 const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const context={document,location:{pathname:'/host',search:'?code=ABCDEF',origin:'https://test.example',host:'test.example'},URLSearchParams,TextEncoder,localStorage:{getItem:k=>storage.get(k)||'',setItem(k,v){storage.set(k,v)},removeItem(k){storage.delete(k)}},window:{},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;
 const state={phase:'judging',isHost:true,questionInstance:23,question:{id:'q',question:'Вопрос',answer:'секретный ответ',points:100,category:'Тест'},players:[{id:'p',name:'Аня',score:0}],settings:{seconds:30},answererId:'p'};
 t.set(state,'host');storage.set('kuranty:tableMode','local');let result=t.question();assert.match(result,/<details class="review review-disclosure" id="answerReview" data-round="23">/);assert.doesNotMatch(result,/<details[^>]+answerReview[^>]+ open/);assert.match(result,/виден на общем экране/);
 storage.set('kuranty:tableMode','phones');assert.match(t.question(),/Только ведущему: правильный ответ/);assert.doesNotMatch(t.question(),/id="answerReview"/);
 t.set({...state,isHost:false,question:{...state.question,answer:undefined}},'screen');assert.doesNotMatch(t.question(),/секретный ответ|answerReview/);
 t.set({...state,isHost:false,me:{id:'p'},question:{...state.question,answer:undefined}},'play');assert.doesNotMatch(t.question(),/секретный ответ|answerReview/);
});
test('offline shared table can check a spoken answer without revealing it until explicit disclosure',()=>{
 const html=readFileSync(new URL('../offline.html',import.meta.url),'utf8'),js=html.match(/<script>([\s\S]*?)<\/script>/)[1],nodes=new Map(),storage=new Map();
 const doc={documentElement:{setAttribute(){}},querySelector(id){if(!['#app','#notice','#fullscreen','#save-status'].includes(id))return null;if(!nodes.has(id))nodes.set(id,{innerHTML:'',value:'',style:{},addEventListener(){},focus(){}});return nodes.get(id)},addEventListener(){}};
 const c=vm.createContext({document:doc,window:{addEventListener(){}},console,setInterval(){},setTimeout(){},clearTimeout(){},TextEncoder,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},confirm:()=>true});
 vm.runInContext(js,c);const run=x=>vm.runInContext(x,c);
 run("add('Анна');go('start');go('select',{questionId:viewGame(g,host).board[0].questions[0].id});go('open');go('hostbuzz',{playerId:g.players[0].id});");
 assert.match(nodes.get('#app').innerHTML,/data-action="judge"/);assert.doesNotMatch(nodes.get('#app').innerHTML,/id="answerReview"/);
 run("go('judge');");assert.match(nodes.get('#app').innerHTML,/<details class="review-disclosure" id="answerReview">/);assert.equal(run('g.deadline'),null);
 run("go('correct');");assert.equal(run('g.players[0].score'),100);assert.doesNotMatch(nodes.get('#app').innerHTML,/id="answerReview"/);
});
