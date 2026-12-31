import {page} from '../worker/page.mjs';import assert from 'node:assert/strict';import vm from 'node:vm';import test from 'node:test';
test('final view supports large tied groups and exposes personal rank without duplicate awards',()=>{
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},ruPlural,finish,roster};');const nodes=new Map();
 const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const context={document,location:{pathname:'/',search:'',origin:'https://test.example',host:'test.example'},URLSearchParams,TextEncoder,localStorage:{getItem(){return ''}},window:{},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;
 for(const [n,word] of [[1,'вопрос'],[2,'вопроса'],[5,'вопросов'],[11,'вопросов'],[21,'вопрос'],[22,'вопроса']])assert.equal(t.ruPlural(n,'вопрос','вопроса','вопросов'),word);
 const players=Array.from({length:20},(_,i)=>({id:String(i),name:'Тест '+i,score:100,correct:1,buzzes:1}));let s={phase:'finished',players,board:[],isHost:false,settings:{seconds:30},packTitle:'Свой набор',packId:'custom',round:0};
 t.set(s,'screen');const screen=t.finish();assert.match(screen,/и ещё 17/);assert.equal((screen.match(/class="rank">01</g)||[]).length,20);assert.doesNotMatch(screen,/Награды вечера/);
 s.me={id:'5'};t.set(s,'play');assert.match(t.finish(),/Ваше место: 1/);assert.doesNotMatch(t.finish(),/Скачать результаты/);
 assert.match(page,/typeof el.focus==='function'/);assert.match(page,/id="phaseAnnounce" aria-live="polite"/);
});
