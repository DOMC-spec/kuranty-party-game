import {page} from '../worker/page.mjs';import assert from 'node:assert/strict';import vm from 'node:vm';import test from 'node:test';
test('superfinal appears only for tied leaders; nonleaders spectate and final returns to results',()=>{
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},finish,mini,miniEligible,miniCanPlay};');const nodes=new Map();
 const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const context={document,location:{pathname:'/',search:'',origin:'https://test.example',host:'test.example'},URLSearchParams,TextEncoder,localStorage:{getItem(){return ''}},window:{},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;let s={phase:'finished',players:[{id:'a',name:'Аня',score:500},{id:'b',name:'Борис',score:500},{id:'c',name:'Вера',score:300}],board:[],isHost:true,settings:{seconds:30},packTitle:'Праздничная',packId:'feast',round:0};
 t.set(s,'host');assert.match(t.finish(),/starttiebreak/);s.players[0].score=600;assert.doesNotMatch(t.finish(),/starttiebreak/);s.players[0].score=500;s.isHost=false;t.set(s,'screen');assert.doesNotMatch(t.finish(),/starttiebreak/);
 s.isHost=true;s.phase='mini';s.mini={kind:'tiebreak',id:'T',title:'Суперфинал',prompt:'Сколько?',unit:'лет',deadline:Date.now()+30000,eligibleIds:['a','b'],totalPlayers:2,guessCount:0,submittedIds:[],returnPhase:'finished'};t.set(s,'host');
 assert.deepEqual(Array.from(t.miniEligible(s.mini),p=>p.id),['a','b']);assert.match(t.mini(),/Суперфинал/);assert.doesNotMatch(t.mini(),/value="c"/);
 s.isHost=false;s.me={id:'c',name:'Вера'};t.set(s,'play');assert.match(t.mini(),/Суперфинал для лидеров/);assert.doesNotMatch(t.mini(),/<form/);
 s.me={id:'a',name:'Аня'};t.set(s,'play');assert.match(t.mini(),/miniguess/);s.me=null;t.set(s,'screen');assert.doesNotMatch(t.mini(),/<form/);
 s.mini={...s.mini,deadline:null,target:97,results:[{playerId:'a',name:'Аня',guess:97,distance:0,won:true}]};s.players[0].score=600;s.isHost=true;t.set(s,'host');assert.match(t.mini(),/К итогам/);assert.match(t.mini(),/Теперь лидирует/);assert.match(t.mini(),/\+100/);assert.doesNotMatch(t.mini(),/\+300/);
 s.players[1].score=600;assert.match(t.mini(),/Первое место всё ещё делят/);
});
