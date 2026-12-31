import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../offline.html',import.meta.url),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const compact={lang:'ru-RU',name:'Ирина Compact',voiceURI:'compact',localService:true},natural={lang:'ru-RU',name:'Русский Natural Enhanced',voiceURI:'natural',localService:true},remote={lang:'ru-RU',name:'Русский Neural Online',voiceURI:'remote',localService:false},unknown={lang:'ru-RU',name:'Неизвестный',voiceURI:'unknown'};
function setup(voices,initial={}){
 const nodes=new Map(),storage=new Map(Object.entries(initial)),spoken=[],events={};let cancelled=0;
 const synth={getVoices:()=>voices,speak:u=>spoken.push(u),cancel:()=>cancelled++,addEventListener:(k,f)=>events[k]=f};
 const doc={documentElement:{setAttribute(){},classList:{toggle(){}}},querySelector(id){if(!nodes.has(id))nodes.set(id,{innerHTML:'',value:'',style:{},dataset:{},addEventListener(){},setAttribute(){},querySelectorAll(){return []},focus(){}});return nodes.get(id)},activeElement:null,addEventListener(){}};
 const c=vm.createContext({document:doc,window:{speechSynthesis:synth,addEventListener:(n,f)=>events[n]=f},SpeechSynthesisUtterance:class{constructor(text){this.text=text}},console,setInterval(){},setTimeout(){},clearTimeout(){},TextEncoder,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},confirm:()=>true});vm.runInContext(script,c);return {nodes,run:x=>vm.runInContext(x,c),spoken,storage,events,get cancels(){return cancelled}};
}

test('Пауза для тоста: без таймера, без озвучки и изменения счёта; возвращает на то же поле',()=>{
 const h=setup([natural]);
 h.run(`let now=1000000;Date.now=()=>now;add('Аня');add('Юра');go('settings',{voice:true});go('start');go('select',{questionId:viewGame(g,host).board[0].questions[0].id});go('open');go('hostbuzz',{playerId:g.players[0].id});go('judge');go('correct');go('back',{questionId:g.questionId})`);
 const snapshot=h.run('JSON.stringify({players:g.players,used:g.used,packId:g.packId})');
 const html=()=>h.nodes.get('#app').innerHTML;
 assert.match(html(),/data-action="startintermission"/);
 assert.equal(h.run("speak('Предыдущий вопрос')"),true);
 const before=h.cancels, spoken=h.spoken.length;
 assert.equal(h.run("go('startintermission')"),true);
 assert.equal(h.run('g.phase'),'intermission');assert.ok(h.cancels>before);
 assert.equal(h.spoken.length,spoken);assert.equal(h.run('g.deadline'),null);
 assert.doesNotMatch(html(),/id="timer"/);assert.match(html(),/data-action="nexttoast"/);assert.match(html(),/data-action="endintermission"/);
 const prompt=h.run('viewGame(g,host).intermission.prompt');assert.ok(html().includes(prompt));
 h.run('now+=300000;clock()');assert.equal(h.run('g.phase'),'intermission');
 assert.equal(h.run("go('nexttoast')"),true);assert.notEqual(h.run('viewGame(g,host).intermission.prompt'),prompt);assert.ok(!html().includes(prompt));
 assert.equal(h.run("go('endintermission')"),true);assert.equal(h.run('g.phase'),'board');
 assert.equal(h.run('JSON.stringify({players:g.players,used:g.used,packId:g.packId})'),snapshot);
 assert.match(html(),/data-action="startintermission"/);assert.equal(h.run('g.players[0].score'),100);
});
