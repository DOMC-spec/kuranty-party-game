import {page} from '../worker/page.mjs';import assert from 'node:assert/strict';import vm from 'node:vm';import test from 'node:test';
test('participant management appears only between rounds, retains draft and matches Unicode name validation',()=>{
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},participantsControl,participantsState,localForm,validateParticipantName};');const nodes=new Map();
 const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const context={document,location:{pathname:'/host',search:'?code=ABCDEF',origin:'https://test.example',host:'test.example'},URLSearchParams,TextEncoder,localStorage:{getItem(){return ''}},window:{},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;const s={phase:'board',isHost:true,players:[{id:'p',name:'Ёлка',score:40},{id:'r',name:'Борис',score:60}],settings:{seconds:30}};t.set(s,'host');
 assert.match(t.participantsControl(),/\/api\/qr\?code=ABCDEF/);assert.match(t.participantsControl(),/id="local"/);assert.match(t.participantsControl(),/id="renameplayer"/);
 const d=t.participantsState();d.id='p';d.name='Тест "команда"';d.open=true;assert.match(t.participantsControl(),/Тест &quot;команда&quot;/);assert.match(t.participantsControl(),/value="p" selected/);
 assert.equal(t.validateParticipantName('  Иван   Петров  '),'Иван Петров');assert.throws(()=>t.validateParticipantName('елка'));assert.equal(t.validateParticipantName('елка','p'),'елка');assert.throws(()=>t.validateParticipantName('я'.repeat(25)));
 s.phase='lobby';assert.doesNotMatch(t.participantsControl(),/id="local"/);s.phase='finished';assert.match(t.participantsControl(),/renameplayer/);assert.doesNotMatch(t.participantsControl(),/\/api\/qr/);
 s.phase='question';assert.equal(t.participantsControl(),'');s.phase='board';s.isHost=false;t.set(s,'screen');assert.equal(t.participantsControl(),'');t.set(s,'play');assert.equal(t.participantsControl(),'');
 assert.match(page,/function voicePrefs\(/);
});
