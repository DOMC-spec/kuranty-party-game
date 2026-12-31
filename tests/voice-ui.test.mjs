import {page} from '../worker/page.mjs';import assert from 'node:assert/strict';import vm from 'node:vm';import test from 'node:test';
test('host voice preview uses only browser voices and rate, guest has no settings',()=>{
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},voicePrefs,voiceLabels,speakText};');
 const nodes=new Map(),spoken=[],voices=[{lang:'en-US',name:'English',voiceURI:'en'},{lang:'ru-RU',name:'Русский 1',voiceURI:'ru1',localService:true},{lang:'ru-RU',name:'Русский 2',voiceURI:'ru2',localService:true}];
 const synth={cancel(){},getVoices(){return voices},speak(u){spoken.push(u)},addEventListener(){}};
 const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const storage={'kuranty:hostVoice':'ru2','kuranty:hostVoiceRate':'1.15'};
 const context={document,location:{pathname:'/',search:'',origin:'https://test.example',host:'test.example'},URLSearchParams,TextEncoder,localStorage:{getItem(k){return storage[k]||''}},window:{speechSynthesis:synth},speechSynthesis:synth,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;t.set({isHost:true},'host');
 assert.match(t.voicePrefs(),/Русский 2/);assert.doesNotMatch(t.voicePrefs(),/English/);assert.equal(t.speakText('Проверка'),true);assert.equal(spoken[0].voice.voiceURI,'ru2');assert.equal(spoken[0].rate,1.15);assert.equal(spoken[0].lang,'ru-RU');t.set({isHost:false},'play');assert.equal(t.voicePrefs(),'');
});
function voiceHarness(voices,initial={}){
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},voicePrefs,voiceLabels,speakText,chooseVoice,voiceChoice,localVoiceMuted,toggleLocalVoice,say};');
 const nodes=new Map(),storage={...initial},spoken=[];let cancels=0;const synth={cancel(){cancels++},getVoices(){return voices},speak(u){spoken.push(u)},addEventListener(){}};
 const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const context={document,location:{pathname:'/',search:'',origin:'https://test.example',host:'test.example'},URLSearchParams,TextEncoder,localStorage:{getItem:k=>storage[k]||'',setItem(k,v){storage[k]=String(v)},removeItem(k){delete storage[k]}},window:{speechSynthesis:synth},speechSynthesis:synth,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;t.set({isHost:true,settings:{voice:true}},'host');return {t,storage,spoken,get cancels(){return cancels}};
}
const localCompact={lang:'ru-RU',name:'Irina Compact',voiceURI:'compact',localService:true},localNatural={lang:'ru-RU',name:'Русский Natural Enhanced',voiceURI:'natural',localService:true},remoteNatural={lang:'ru-RU',name:'Русский Neural Online',voiceURI:'remote',localService:false},english={lang:'en-US',name:'English Natural',voiceURI:'en',localService:true};
test('automatic voice favors available high-quality local Russian, never silently chooses online',()=>{
 const {t,spoken}=voiceHarness([remoteNatural,localCompact,english,localNatural]);assert.match(t.voicePrefs(),/Авто: лучший локальный русский/);assert.match(t.voicePrefs(),/может использовать сеть/);assert.match(t.voicePrefs(),/name="pitch"/);assert.match(t.voicePrefs(),/voicemute/);assert.doesNotMatch(t.voicePrefs(),/English Natural/);
 assert.equal(t.speakText('Проверка',true),true);assert.equal(spoken[0].voice.voiceURI,'natural');assert.equal(spoken[0].rate,.92);assert.equal(spoken[0].pitch,1);assert.equal(spoken[0].lang,'ru-RU');
});
test('remote or unidentified fallback requires explicit approval; no voices means silent auto, user can choose system fallback',()=>{
 const h=voiceHarness([remoteNatural,localCompact],{'kuranty:hostVoice':'remote','kuranty:hostVoiceRate':'1.15','kuranty:hostVoicePitch':'0.9'}),{t,spoken,storage}=h;
 assert.equal(t.speakText('А'),true);assert.equal(spoken.at(-1).voice.voiceURI,'compact');assert.equal(spoken.at(-1).rate,1.15);assert.equal(spoken.at(-1).pitch,.9);
 assert.equal(t.chooseVoice('remote',()=>false),false);assert.equal(storage['kuranty:hostVoiceNetworkConsent'],undefined);assert.equal(t.chooseVoice('remote',()=>true),true);assert.equal(t.speakText('Б'),true);assert.equal(spoken.at(-1).voice.voiceURI,'remote');assert.equal(storage['kuranty:hostVoiceNetworkConsent'],'remote');
 assert.equal(t.chooseVoice('compact',()=>{throw Error('local must not ask')}),true);assert.equal(storage['kuranty:hostVoiceNetworkConsent'],undefined);assert.equal(t.chooseVoice('not-found',()=>true),false);
 const empty=voiceHarness([]);assert.equal(empty.t.speakText('Секрет'),false);assert.equal(empty.spoken.length,0);assert.match(empty.t.voicePrefs(),/Локальный русский голос пока не найден/);assert.equal(empty.t.chooseVoice('@browser-default',()=>false),false);assert.equal(empty.t.chooseVoice('@browser-default',()=>true),true);assert.equal(empty.t.speakText('Проверка',true),true);assert.equal(empty.spoken[0].voice,undefined);assert.equal(empty.spoken[0].lang,'ru-RU');
});
test('local mute stops speech, explicit preview still works, guests and TV never speak and repeated result poll deduplicates',()=>{
 const h=voiceHarness([localNatural]),{t,spoken}=h;assert.equal(t.localVoiceMuted(),false);t.toggleLocalVoice();assert.equal(t.localVoiceMuted(),true);assert.ok(h.cancels>0);assert.equal(t.speakText('Не читать'),false);assert.equal(t.speakText('Явная проба',true),true);t.toggleLocalVoice();assert.equal(t.localVoiceMuted(),false);
 const state={isHost:true,settings:{voice:true},phase:'revealed',round:1,questionInstance:42,question:{id:'q',question:'Вопрос'},result:{correct:true,playerId:'a',answer:'Ответ',comment:'Верно'},revision:7};t.set(state,'host');t.say();const n=spoken.length;assert.equal(spoken.at(-1).text,'Верно Правильный ответ: Ответ');state.revision=8;t.say();assert.equal(spoken.length,n);state.result={...state.result,answer:'Другой ответ'};t.say();assert.equal(spoken.length,n+1);
 state.settings.voice=false;state.result.answer='Не читать';t.say();assert.equal(spoken.length,n+1);t.set({...state,settings:{voice:true},isHost:false},'play');assert.equal(t.voicePrefs(),'');assert.equal(t.speakText('Гость',true),false);t.set({...state,isHost:true},'screen');assert.equal(t.speakText('ТВ',true),false);assert.equal(t.voicePrefs(),'');
});
test('online host pauses narration when round pauses or someone takes the floor',()=>{
 const h=voiceHarness([localNatural]),{t,spoken}=h;
 const state={isHost:true,settings:{voice:true},phase:'question',questionInstance:1,question:{id:'q',question:'Вопрос'},revision:1};
 t.set(state,'host');t.say();assert.equal(spoken.length,1);
 const before=h.cancels;state.paused=true;state.revision++;t.say();assert.ok(h.cancels>before);assert.equal(spoken.length,1);
 state.paused=false;t.say();assert.equal(spoken.length,1,'no repeat on resume');
 state.phase='answering';const beforeFloor=h.cancels;t.say();assert.ok(h.cancels>beforeFloor);
});
