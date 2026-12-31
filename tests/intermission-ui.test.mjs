import {page} from '../worker/page.mjs';import assert from 'node:assert/strict';import vm from 'node:vm';import test from 'node:test';
function voiceHarness(voices,initial={}){
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},voicePrefs,voiceLabels,speakText,chooseVoice,voiceChoice,localVoiceMuted,toggleLocalVoice,say,intermission,board,announcePhase};');
 const nodes=new Map(),storage={...initial},spoken=[];let cancels=0;const synth={cancel(){cancels++},getVoices(){return voices},speak(u){spoken.push(u)},addEventListener(){}};
 const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const context={document,location:{pathname:'/',search:'',origin:'https://test.example',host:'test.example'},URLSearchParams,TextEncoder,localStorage:{getItem:k=>storage[k]||'',setItem(k,v){storage[k]=String(v)},removeItem(k){delete storage[k]}},window:{speechSynthesis:synth},speechSynthesis:synth,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;t.set({isHost:true,settings:{voice:true}},'host');return {t,storage,spoken,get cancels(){return cancels}};
}

test('intermission is host-controlled, displays prompt on all devices and announces it only once',()=>{
 const {t,spoken}=voiceHarness([{lang:'ru-RU',name:'Russian',voiceURI:'local',localService:true}]);
 const s={phase:'board',players:[{id:'p',name:'Анна',score:200}],board:[],isHost:true,settings:{voice:true},packTitle:'Праздничная',round:2};
 t.set(s,'host');assert.match(t.board(),/startintermission/);
 s.phase='intermission';s.intermission={number:1,total:8,prompt:'Кому хочется сказать спасибо?'};
 for(const mode of ['host','play','screen']){
  s.isHost=mode==='host';s.me=mode==='play'?s.players[0]:null;t.set(s,mode);const html=t.intermission();
  assert.match(html,/Кому хочется сказать спасибо/);assert.doesNotMatch(html,/timerarc|id="digits"|<form/);assert.equal(html.includes('nexttoast'),s.isHost);assert.equal(html.includes('endintermission'),s.isHost);
  t.say();t.say();assert.equal(spoken.length,1);
 }
 s.isHost=true;t.set(s,'host');s.intermission={number:2,total:8,prompt:'За какие добрые дела благодарны?'};
 t.say();t.say();assert.equal(spoken.length,2);assert.equal(spoken.at(-1).text,s.intermission.prompt);
 assert.equal(s.players[0].score,200);s.phase='board';s.intermission=null;t.say();s.phase='intermission';s.intermission={number:2,total:8,prompt:'За какие добрые дела благодарны?'};t.say();assert.equal(spoken.length,3);
});
