import {page} from '../worker/page.mjs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
test('memory: host, TV and phone keep questions hidden during study and remove words at deadline',()=>{
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},tick,mini,board,miniDone,pauseUI,remainingSeconds,miniRemaining,targetTotal,progress};');
 const nodes=new Map();
 const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const context={document,location:{pathname:'/',search:'',origin:'https://test.example',host:'test.example'},URLSearchParams,localStorage:{getItem(){return ''}},window:{},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;
 let s={phase:'board',players:[{id:'p',name:'Анна',score:0},{id:'r',name:'Борис',score:0}],board:[],isHost:true,settings:{seconds:10},packTitle:'Праздничная',round:0};

 t.set(s,'host');assert.match(t.board(),/startmemory/);
 const m={kind:'memory',id:'m',memoryPhase:'memorize',prompt:'Секретный вопрос?',options:['Альфа','Бета','Гамма','Дельта'],memoryItems:['Лампа','Дудка'],deadline:Date.now()+12000};
 Object.assign(s,{phase:'mini',mini:m,deadline:m.deadline});
 for(const mode of ['host','screen','play']){s.isHost=mode==='host';s.me=mode==='play'?s.players[0]:null;t.set(s,mode);assert.match(t.mini(),/№ 1.+Лампа/);assert.doesNotMatch(t.mini(),/Секретный вопрос|Альфа|<form/);assert.equal(t.mini().includes('memoryask'),s.isHost);}
 s.isHost=true;t.set(s,'host');s.paused=true;assert.doesNotMatch(t.mini(),/Лампа/);s.paused=false;
 const grid=document.getElementById('memorygrid'),ask={disabled:true};grid.textContent='Лампа';const app=document.getElementById('app');app.querySelector=sel=>sel==='[data-act=memoryask]'?ask:null;
 s.deadline=m.deadline=Date.now()-1;t.tick();assert.equal(grid.textContent,'');assert.equal(ask.disabled,false);
 m.memoryPhase='answer';s.deadline=m.deadline=Date.now()+20000;assert.match(t.mini(),/Секретный вопрос/);assert.match(t.mini(),/minihostguess/);assert.doesNotMatch(t.mini(),/Лампа/);
 s.isHost=false;s.me=s.players[0];t.set(s,'play');assert.match(t.mini(),/value="0"/);m.results=[];m.answerIndex=1;assert.match(t.mini(),/Память \/ Ответ/);assert.match(t.mini(),/Лампа/);
});
