import {page} from '../worker/page.mjs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
test('majority renderer displays choices and hides distribution until reveal, including ties',()=>{
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},mini,board,miniDone,pauseUI,remainingSeconds,miniRemaining,targetTotal,progress};');
 const nodes=new Map();
 const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const context={document,location:{pathname:'/',search:'',origin:'https://test.example',host:'test.example'},URLSearchParams,localStorage:{getItem(){return ''}},window:{},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;
 let s={phase:'board',players:[{id:'p',name:'Анна',score:0},{id:'r',name:'Борис',score:0}],board:[],isHost:true,settings:{seconds:10},packTitle:'Праздничная',round:0};
 t.set(s,'host');assert.match(t.board(),/startmajority/);
 s.phase='mini';s.mini={id:'M',kind:'majority',title:'Совпадение',prompt:'Куда отправимся?',options:['Париж','Осло','Торонто','Минск'],deadline:Date.now()+30000,submittedIds:[],guessCount:0,totalPlayers:2};t.set(s,'host');assert.match(t.mini(),/Совпадение/);assert.match(t.mini(),/minihostguess/);assert.ok(!t.mini().includes('vote-chart'));
 s.isHost=false;s.me={id:'p',name:'Анна'};t.set(s,'play');assert.match(t.mini(),/value="0"/);assert.match(t.mini(),/большинство/);s.mini.myGuess=0;s.mini.submittedIds=['p'];s.mini.guessCount=1;assert.match(t.mini(),/Ответ принят/);assert.ok(!t.mini().includes('vote-chart'));
 s.me=null;t.set(s,'screen');assert.ok(!t.mini().includes('<form'));s.mini={...s.mini,deadline:null,counts:[1,1,0,0],winnerIndex:null,results:[{playerId:'p',name:'Анна',guess:0,label:'Париж',won:false},{playerId:'r',name:'Борис',guess:1,label:'Осло',won:false}]};assert.match(t.mini(),/Ничья/);assert.match(t.mini(),/50%/);
 s.mini.counts=[2,0,0,0];s.mini.winnerIndex=0;s.mini.results.forEach(x=>{x.guess=0;x.label='Париж';x.won=true});assert.match(t.mini(),/vote-winner/);assert.match(t.mini(),/100%/);assert.match(t.mini(),/Анна и Борис/);
 s.board=[{questions:Array.from({length:25},(_,i)=>({id:String(i),used:i<3}))}];s.settings.targetQuestions=5;assert.equal(t.targetTotal(),5);assert.match(t.progress(),/3 \/ 5/);
 s.paused=true;s.pausedRemainingMs=11250;s.deadline=null;s.mini.deadline=null;s.isHost=true;t.set(s,'host');assert.equal(t.remainingSeconds(null),12);assert.equal(t.miniRemaining(s.mini),12);assert.match(t.pauseUI(),/Продолжить игру/);
 s.isHost=false;t.set(s,'play');assert.match(t.pauseUI(),/Ждите ведущего/);assert.doesNotMatch(t.pauseUI(),/data-act="resume"/);

});
