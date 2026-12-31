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
 const c=vm.createContext({document:doc,window:{speechSynthesis:synth,addEventListener:(n,f)=>events[n]=f},SpeechSynthesisUtterance:class{constructor(text){this.text=text}},console,setInterval(){},setTimeout(){},clearTimeout(){},TextEncoder,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},confirm:()=>true});vm.runInContext(script,c);return {run:x=>vm.runInContext(x,c),spoken,storage,events,get cancels(){return cancelled}};
}
test('offline voice settings prefer high-quality Russian local voice, rate and pitch, never online or unknown',()=>{
 const h=setup([remote,compact,unknown,natural]);assert.match(h.run('offlineVoicePrefs()'),/Прослушать/);assert.match(h.run('offlineVoicePrefs()'),/Русский Natural/);assert.doesNotMatch(h.run('offlineVoicePrefs()'),/Neural Online|Неизвестный/);
 assert.equal(h.run("speak('Не читать')"),false);assert.equal(h.run("speak('Проверка',true)"),true);assert.equal(h.spoken[0].voice.voiceURI,'natural');assert.equal(h.spoken[0].rate,.92);
 assert.equal(h.run("setOfflineVoice('uri','remote')"),false);assert.equal(h.run("setOfflineVoice('uri','compact')"),true);assert.equal(h.run("setOfflineVoice('rate',1.15)"),true);assert.equal(h.run("setOfflineVoice('pitch',.9)"),true);assert.equal(h.run("setOfflineVoice('rate',2)"),false);
 assert.equal(h.run("speak('Проверка 2',true)"),true);assert.equal(h.spoken.at(-1).voice.voiceURI,'compact');assert.equal(h.spoken.at(-1).rate,1.15);assert.equal(h.spoken.at(-1).pitch,.9);
 const restored=setup([natural,compact],Object.fromEntries(h.storage));assert.equal(restored.run("speak('Проверка',true)"),true);assert.equal(restored.spoken[0].voice.voiceURI,'compact');assert.equal(restored.spoken[0].rate,1.15);
});
test('offline voice with no local Russian cannot preview a remote voice or silently fall back',()=>{
 const h=setup([remote,unknown],{'kuranty:offlineVoicePrefs':JSON.stringify({uri:'remote',rate:2,pitch:4})});assert.equal(h.run("speak('Секрет',true)"),false);assert.equal(h.spoken.length,0);assert.match(h.run('offlineVoiceStatus()'),/не найден/);assert.equal(h.run('offlineVoice.rate'),.92);assert.equal(h.run('offlineVoice.pitch'),1);
});
test('starting midnight cancels ongoing offline reading, without altering score or preferences',()=>{
 const h=setup([natural]);h.run("add('Анна');go('settings',{voice:true});go('start');go('select',{questionId:viewGame(g,host).board[0].questions[0].id})");assert.equal(h.spoken.length,1);const before=h.cancels;h.run('openMidnight(true)');assert.ok(h.cancels>before);assert.equal(h.run('g.settings.voice'),true);
});
