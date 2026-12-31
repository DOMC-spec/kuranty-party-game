import {page} from '../worker/page.mjs';import assert from 'node:assert/strict';import vm from 'node:vm';import test from 'node:test';
test('guest recovery key is copied privately, not rendered, and host controls never appear to spectators',async()=>{
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m,c,t){s=v;mode=m;code=c;token=t},pending(k){pendingPlayerKey=k},playerKeysControl,playerRecoveryForm,savePlayerKey};');const nodes=new Map();
 let copied='';const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const context={document,location:{pathname:'/',search:'',origin:'https://test.example',host:'test.example'},URLSearchParams,TextEncoder,localStorage:{getItem(){return ''}},navigator:{clipboard:{writeText:async v=>{copied=v}}},window:{},setTimeout:()=>1,clearTimeout(){}};vm.createContext(context);vm.runInContext(js,context);const t=context.test;const s={phase:'board',isHost:true,players:[{id:'p',name:'Анна',score:40},{id:'r',name:'Борис',score:60}]},room='ABCDEF',host='a'.repeat(64),guest='b'.repeat(64);
 t.set(s,'host',room,host);t.playerKeysControl();t.pending({code:room,token:guest});
 let html=t.playerKeysControl();assert.match(html,/reissueplayer/);assert.match(html,/saveplayerkey/);assert.ok(!html.includes(host));assert.ok(!html.includes(guest));
 assert.equal(await t.savePlayerKey(),true);assert.equal(copied,room+':'+guest);assert.doesNotMatch(t.playerKeysControl(),/saveplayerkey/);
 t.pending({code:room,token:host});assert.equal(await t.savePlayerKey(),false);assert.equal(copied,room+':'+guest);
 s.isHost=false;t.set(s,'screen',room,'');assert.equal(t.playerKeysControl(),'');assert.equal(t.playerRecoveryForm(),'');t.set(s,'play',room,'');assert.equal(t.playerKeysControl(),'');assert.match(t.playerRecoveryForm(),/type="password"/);assert.match(page,/data.isHost\|\|!data.me/);
});
