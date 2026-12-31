import {randomBytes,timingSafeEqual,randomInt} from 'node:crypto';
import {PACKS} from '../worker/questions.mjs';
const defaultIndex=Math.max(0,PACKS.findIndex(p=>p.id==='family'));
const packFor=g=>PACKS.find(p=>p.id===g.packId)??PACKS[defaultIndex];
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code=()=>Array.from(randomBytes(6),b=>alphabet[b&31]).join('');
const key=()=>randomBytes(32).toString('hex');
const valid=(v)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const equal=(a,b)=>valid(a)&&valid(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export class AutoError extends Error{constructor(status,message){super(message);this.status=status}}
const req=(ok,msg,status=409)=>{if(!ok)throw new AutoError(status,msg)};
const tidy=s=>s.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/gu,' ');
const bounded=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\x00-\x1f]/.test(s);
const MINI_KINDS=['closest','blitz','memory','majority','sequence','odd','math','memo'];
const MINI_TITLES={closest:'Ближе всех',blitz:'Блиц',memory:'Память',majority:'Совпадение',sequence:'Повтори последовательность',odd:'Лишний символ',math:'Быстрый счёт',memo:'Мемо'};
const closest=[
 ['Сколько минут в семи сутках?',10080,'мин','7 × 24 × 60 = 10 080 минут.'],
 ['Сколько клеток на обычной шахматной доске?',64,'клеток','Восемь рядов по восемь клеток.'],
 ['Сколько секунд в одном часе?',3600,'с','60 × 60 = 3 600 секунд.'],
 ['Сколько сантиметров в трёх метрах?',300,'см','В метре 100 сантиметров.']
].map(([prompt,target,unit,explanation])=>({prompt,target,unit,explanation}));
const blitz=[
 ['Какая планета ближе всех к Солнцу?',['Марс','Меркурий','Венера','Юпитер'],1],
 ['Сколько сторон у шестиугольника?',['Семь','Пять','Восемь','Шесть'],3],
 ['Какой инструмент имеет клавиши?',['Флейта','Скрипка','Рояль','Барабан'],2],
 ['Как называют замёрзшую воду?',['Лёд','Пар','Туман','Роса'],0]
].map(([prompt,options,answerIndex])=>({prompt,options,answerIndex,explanation:'Верный вариант: '+options[answerIndex]+'.'}));
const majority=[
 ['Какое занятие лучше для зимнего вечера?',['Кино','Настольная игра','Прогулка','Чтение']],
 ['Что приятнее найти под ёлкой?',['Книга','Сладости','Впечатление','Сюрприз']],
 ['Какой цвет больше напоминает праздник?',['Золотой','Красный','Зелёный','Белый']],
 ['Что выберет большинство на десерт?',['Торт','Мороженое','Фрукты','Печенье']]
].map(([prompt,options])=>({prompt,options}));
const memory=[
 'мандарин свеча открытка снежинка шарф лента',
 'чайник чашка ложка печенье салфетка тарелка',
 'лиса ёлка сова санки фонарь варежка',
 'скрипка рояль барабан труба флейта арфа'
].map((line,i)=>{const words=line.split(' '),pos=(i+2)%6,answerIndex=(i+1)%4,options=[1,3,5].map(x=>words[(pos+x)%6]);options.splice(answerIndex,0,words[pos]);return {words,options,answerIndex,prompt:'Какое слово было на месте № '+(pos+1)+'?',explanation:'На этом месте было слово «'+words[pos]+'».'}});
const SEQUENCE_LENGTHS=[4,6,8],SEQUENCE_SECONDS=[12,15,20],SEQUENCE_STEP=900,SEQUENCE_INTRO=400;
const SEQUENCE_SYMBOLS=[{id:0,name:'Красный круг',shape:'circle',color:'#e85b5b'},{id:1,name:'Жёлтый квадрат',shape:'square',color:'#ffda69'},{id:2,name:'Зелёный треугольник',shape:'triangle',color:'#59ca8a'},{id:3,name:'Синий ромб',shape:'diamond',color:'#74a9f6'}];
const sequence=Array.from({length:20},(_,i)=>({id:i}));
function makeSequence(length){const p=[];for(let i=0;i<length;i++){let x=randomInt(i?3:4);if(i&&x>=p[i-1])x++;p.push(x)}return p}
const odd=Array.from({length:20},(_,i)=>({id:i})),math=Array.from({length:20},(_,i)=>({id:i}));
const CHALLENGE_KINDS=new Set(['sequence','odd','math']);
const SHAPES=[{name:'Круг',shape:'circle'},{name:'Квадрат',shape:'square'},{name:'Треугольник',shape:'triangle'},{name:'Ромб',shape:'diamond'}];
function makeOdd(level){const gridSize=3+level,common=randomInt(4),raw=randomInt(3),other=raw>=common?raw+1:raw,answerIndex=randomInt(gridSize*gridSize);return {gridSize,answerIndex,cells:Array.from({length:gridSize*gridSize},(_,id)=>({id,index:id,...SHAPES[id===answerIndex?other:common],color:'#ffda69'}))}}
function makeMath(level){let a,b,c,prompt,target;if(level===0){a=randomInt(2,13);b=randomInt(2,13);prompt=a+' + '+b;target=a+b}else if(level===1){a=randomInt(12,31);b=randomInt(3,a);prompt=a+' − '+b;target=a-b}else{a=randomInt(2,9);b=randomInt(2,9);c=randomInt(1,10);prompt=a+' × '+b+' + '+c;target=a*b+c}const options=[target],below=randomInt(Math.min(3,target)+1);const lower=Array.from({length:Math.min(target,8)},(_,i)=>target-i-1),upper=Array.from({length:8},(_,i)=>target+i+1);for(let n=0;n<below;n++)options.push(lower.splice(randomInt(lower.length),1)[0]);for(let n=below;n<3;n++)options.push(upper.splice(randomInt(upper.length),1)[0]);for(let i=options.length-1;i>0;i--){const j=randomInt(i+1);[options[i],options[j]]=[options[j],options[i]]}return {prompt,options:options.map(String),answerIndex:options.indexOf(target)}}
const memo=Array.from({length:25},(_,id)=>({id}));
const MEMO_FACES=['★','♥','◆','▲','●','■','✿','☾'];
function makeMemo(){const cards=[...MEMO_FACES,...MEMO_FACES];for(let i=cards.length-1;i>0;i--){const j=randomInt(i+1);[cards[i],cards[j]]=[cards[j],cards[i]]}return cards}
const MINI_BANK={closest,blitz,memory,majority,sequence,odd,math,memo};
const MINI_INFO={closest:{description:'Назовите число, ближайшее к ответу.',points:300},blitz:{description:'Выберите правильный вариант из четырёх.',points:200},memory:{description:'Запомните слова и ответьте на вопрос.',points:200},majority:{description:'Угадайте самый популярный вариант.',points:150},sequence:{description:'Запомните три последовательности по 4, 6 и 8 символов. Повторите их; точность по позициям определит рейтинг.',points:300},odd:{description:'Найдите единственный отличающийся символ на трёх полях 3×3, 4×4 и 5×5.',points:300},math:{description:'Решите три коротких примера, выбрав ответ из четырёх вариантов. Считается точность, а не скорость.',points:300}};
const miniOnly=g=>g.mode==='mini-only';
MINI_INFO.memo={description:'Открывайте карточки по две и находите пары. 45 секунд.',points:300};
const miniChoices=g=>MINI_KINDS.filter(k=>!miniOnly(g)||!['closest','blitz'].includes(k)).filter(k=>(g.miniUsed??[]).filter(x=>x.kind===k).length<MINI_BANK[k].length).map(k=>({id:k,title:MINI_TITLES[k],...MINI_INFO[k],rule:MINI_INFO[k].description}));
const miniTask=g=>MINI_BANK[g.mini.kind][g.mini.index];
const current=g=>packFor(g).categories.flatMap(c=>c.questions).find(q=>q.id===g.questionId);
const categoryFor=(g,q)=>packFor(g).categories.find(c=>c.questions.some(x=>x.id===q.id));
const available=g=>packFor(g).categories.filter(c=>c.questions.some(q=>!g.used.includes(q.id)));
const questionChoices=g=>available(g).flatMap(c=>c.questions.filter(q=>!g.used.includes(q.id)).map(q=>({id:q.id,q,c,used:c.questions.filter(x=>g.used.includes(x.id)).length})));
function resolveVote(g,list,value,choices){const ranked=choices.map(c=>({...c,count:list.filter(v=>value(v.value)===c.id).length}));ranked.sort((a,b)=>b.count-a.count||(a.used??0)-(b.used??0)||(a.q?.points??0)-(b.q?.points??0));return ranked}
const legacyVote=(g,id)=>questionChoices(g).find(x=>x.id===id)?.id??questionChoices(g).find(x=>x.c.id===id)?.id;
const questionRank=g=>resolveVote(g,g.votes,v=>legacyVote(g,v),questionChoices(g));
const miniRank=g=>resolveVote(g,g.miniVotes??[],v=>v,miniChoices(g).map(c=>({...c,used:(g.miniUsed??[]).filter(x=>x.kind===c.id).length})));
const wonVote=(g,list,rank)=>list.length>=g.eligibleIds.length||rank.length===1||rank[0]?.count>(rank[1]?.count??0)+g.eligibleIds.length-list.length;
const activePlayers=g=>g.players.filter(p=>p.active!==false);
const activeIds=g=>activePlayers(g).map(p=>p.id);
const isEligible=(g,p)=>g.eligibleIds.includes(p.id);
const player=(g,t)=>g.players.find(p=>equal(t,p.token));
const everybody=(g,list)=>g.eligibleIds.length>0&&g.eligibleIds.every(id=>list.some(x=>x.playerId===id));
function transition(g,phase,deadline){g.phase=phase;g.phaseId++;g.revision++;g.deadline=deadline}
function nextPackIndex(previous){const current=PACKS.indexOf(packFor(previous));const history=new Set([...(previous.questionHistory??[]),...(previous.used??[])]);const order=Array.from({length:PACKS.length},(_,i)=>(current+i+1)%PACKS.length);return order.find(i=>PACKS[i].categories.every(c=>c.questions.every(q=>!history.has(q.id))))??order[0]}
function cumulativeHistory(previous){return [...new Set([...(previous?.questionHistory??[]),...(previous?.used??[])])].slice(-250)}
export function newAutoGame(now=Date.now(),{rounds=15,previous=null}={}){
 req(Number.isFinite(now),'Некорректное время.',400);req(Number.isInteger(rounds)&&rounds>=1&&rounds<=25,'От 1 до 25 раундов.',400);
 const packIndex=previous?nextPackIndex(previous):defaultIndex;
 return {version:1,code:code(),packId:PACKS[packIndex].id,packIndex,questionHistory:cumulativeHistory(previous),phase:'lobby',phaseId:1,revision:1,deadline:null,readyEarliest:null,readyLatest:null,round:0,totalRounds:rounds,mode:'mix',modeVotes:[],players:[],eligibleIds:[],votes:[],answers:[],againIds:[],miniUsed:[],miniVotes:[],mini:null,used:[],questionId:null,result:null};
}
export function joinAutoGame(g,name,now=Date.now()){
 advanceAutoGame(g,now);req(g.phase!=='finished','Игра завершена.');req(activePlayers(g).length<20&&g.players.length<100,'За столом уже 20 игроков.');
 req(bounded(name,24)&&tidy(name).length>0,'Введите имя до 24 символов.',400);name=name.trim();
 req(!g.players.some(p=>tidy(p.name)===tidy(name)),'Это имя уже занято.');
 const p={id:key().slice(0,20),token:key(),name,active:true,ready:false,score:0,correct:0};g.players.push(p);g.revision++;
 return {id:p.id,token:p.token};
}
function repeat(g,now){
 g.packIndex=nextPackIndex(g);g.questionHistory=cumulativeHistory(g);g.packId=PACKS[g.packIndex].id;g.round=0;g.used=[];g.againIds=[];g.miniUsed=[];g.mini=null;for(const p of g.players){p.score=0;p.correct=0;p.ready=true}
 if(miniOnly(g))beginMiniOnlyRound(g,now);else beginVote(g,now);
}
function beginVote(g,now){
 g.eligibleIds=activeIds(g);g.votes=[];g.modeVotes=[];g.answers=[];g.questionId=null;g.result=null;g.mini=null;g.roulette=null;
 g.round++;transition(g,'category',now+45000);
}
function openQuestion(g,q,now){g.eligibleIds=g.eligibleIds.filter(id=>activeIds(g).includes(id));g.questionId=q.id;g.used.push(q.id);g.answers=[];g.roulette=null;transition(g,'question',now+30000)}
function pickQuestion(g,now){
 const ranked=questionRank(g);if(!ranked.length){transition(g,'finished',null);return}
 const top=ranked[0];if(top.count>g.eligibleIds.length/2){openQuestion(g,top.q,now);return}
 const nominees=ranked.filter(x=>x.count>0),pool=nominees.length?nominees:ranked;
 if(pool.length===1){openQuestion(g,pool[0].q,now);return}
 g.roulette={choices:pool.map(x=>({id:x.id,category:x.c.title,points:x.q.points})),winnerId:pool[randomInt(pool.length)].id};
 transition(g,'roulette',now+3000);
}
function reveal(g,now){
 const q=current(g);req(q,'Вопрос недоступен.');
 const result=g.eligibleIds.map(id=>{const p=g.players.find(x=>x.id===id),a=g.answers.find(x=>x.playerId===id),correct=!!a&&q.answers.some(v=>tidy(v)===tidy(a.value));if(correct){p.score+=q.points;p.correct++}return {playerId:id,name:p.name,correct,submitted:!!a,points:correct?q.points:0}});
 g.result={answer:q.answers[0],explanation:q.explanation,answers:result};transition(g,'reveal',now+6000);
}
function beginMiniVote(g,now){g.miniVotes=[];g.eligibleIds=activeIds(g);g.questionId=null;g.result=null;g.mini=null;transition(g,'miniVote',now+45000)}
function beginMiniOnlyRound(g,now){if(g.round>=g.totalRounds||!miniChoices(g).length){transition(g,'finished',null);return}g.round++;g.votes=[];g.modeVotes=[];g.answers=[];g.roulette=null;beginMiniVote(g,now)}
const modeVoters=g=>(g.modeVotes??[]).filter(id=>g.eligibleIds.includes(id)&&activeIds(g).includes(id));
const modeNeeded=g=>Math.floor(g.eligibleIds.filter(id=>activeIds(g).includes(id)).length/2)+1;
function switchMode(g,now){g.mode='mini-only';g.totalRounds=5;g.round=0;beginMiniOnlyRound(g,now)}
function beginMini(g,now,kind){
 g.eligibleIds=g.eligibleIds.filter(id=>activeIds(g).includes(id));g.miniUsed??=[];const bank=MINI_BANK[kind];
 const used=g.miniUsed.filter(x=>x.kind===kind).map(x=>x.index),index=bank.findIndex((_,i)=>!used.includes(i));
 g.miniUsed.push({kind,index:index<0?0:index});g.mini={kind,index:index<0?0:index,stage:kind==='memory'||kind==='sequence'?'memorize':'answer',submissions:[],result:null};g.questionId=null;g.result=null;
 if(kind==='memo'){const m=g.mini;m.board=makeMemo();m.memoRows=g.eligibleIds.map(playerId=>({playerId,matched:[],first:null,second:null,hideRemaining:null,attempted:false,flipId:0}));transition(g,'mini',now+45000);return}
 if(CHALLENGE_KINDS.has(kind)){const m=g.mini;if(kind==='sequence')m.patterns=SEQUENCE_LENGTHS.map(makeSequence);else m.tasks=[0,1,2].map(kind==='odd'?makeOdd:makeMath);m.subroundIndex=0;m.participants=[...g.eligibleIds];m.accuracy=m.participants.map(playerId=>({playerId,rounds:[],submitted:false}));transition(g,'mini',now+(kind==='sequence'?SEQUENCE_INTRO+SEQUENCE_STEP*SEQUENCE_LENGTHS[0]:SEQUENCE_SECONDS[0]*1000));return}
 transition(g,'mini',now+(kind==='memory'?12000:kind==='blitz'?20000:30000));
}
function finishChallengeSubround(g,now){const m=g.mini,idx=m.subroundIndex,sequenceMode=m.kind==='sequence',pattern=sequenceMode?m.patterns[idx]:null,task=sequenceMode?null:m.tasks[idx];for(const row of m.accuracy){const a=m.submissions.find(x=>x.playerId===row.playerId);const hits=a?(sequenceMode?pattern.reduce((n,x,i)=>n+(a.value[i]===x?1:0),0):Number(a.value===task.answerIndex)):0;row.rounds[idx]=hits;if(a)row.submitted=true}if(idx+1<3){m.subroundIndex++;m.submissions=[];m.stage=sequenceMode?'memorize':'answer';g.eligibleIds=m.participants.filter(id=>activeIds(g).includes(id));transition(g,'mini',now+(sequenceMode?SEQUENCE_INTRO+SEQUENCE_STEP*SEQUENCE_LENGTHS[m.subroundIndex]:SEQUENCE_SECONDS[m.subroundIndex]*1000));return}const max=sequenceMode?18:3,total=row=>row.rounds.reduce((n,x)=>n+x,0),rank=[...new Set(m.accuracy.map(total).filter(x=>x>0))].sort((a,b)=>b-a);const answers=m.accuracy.map(row=>{const p=g.players.find(x=>x.id===row.playerId);const accuracy=total(row),rankIndex=rank.indexOf(accuracy),points=accuracy===0?0:([300,200,100][rankIndex]??0);p.score+=points;return {playerId:row.playerId,name:p.name,accuracy,total:max,subrounds:[...row.rounds],correct:accuracy===max,submitted:row.submitted,points}});m.result={explanation:sequenceMode?'Точность по позициям за три подраунда. Равный результат даёт одинаковую награду.':'Три задания: количество правильных ответов определяет место, скорость не учитывается.',answers};transition(g,'miniReveal',now+8000)}
function memoLocked(g,row,now){return row.second!==null&&g.deadline-now>row.hideRemaining}
function memoFlip(g,p,a,now){const m=g.mini,row=m.memoRows.find(x=>x.playerId===p.id),value=a?.index;req(row&&Number.isInteger(value)&&value>=0&&value<16,'Некорректная карточка.',400);req(Number.isInteger(a?.flipId)&&a.flipId===(row.flipId??0),'Этот ход уже принят или устарел.');req(!memoLocked(g,row,now),'Подождите, пока карточки закроются.');if(row.second!==null){row.first=null;row.second=null;row.hideRemaining=null}req(!row.matched.includes(value)&&row.first!==value,'Карточка уже открыта.');row.flipId=(row.flipId??0)+1;row.attempted=true;if(row.first===null)row.first=value;else if(m.board[row.first]===m.board[value]){row.matched.push(row.first,value);row.first=null;if(row.matched.length===16)m.submissions.push({playerId:p.id,value:8})}else{row.second=value;row.hideRemaining=g.deadline-now-850}}
function revealMemo(g,now){const m=g.mini,rank=[...new Set(m.memoRows.map(r=>r.matched.length/2).filter(n=>n>0))].sort((a,b)=>b-a);m.result={explanation:'Найденные пары определяют место; равный результат даёт одинаковые баллы.',answers:m.memoRows.map(row=>{const p=g.players.find(x=>x.id===row.playerId),accuracy=row.matched.length/2,points=accuracy?([300,200,100][rank.indexOf(accuracy)]??0):0;p.score+=points;return {playerId:p.id,name:p.name,accuracy,total:8,correct:accuracy===8,submitted:row.attempted,points}})};transition(g,'miniReveal',now+8000)}
function revealMini(g,now){
 const m=g.mini,q=miniTask(g),counts=[0,0,0,0];let winnerIndex=null,best=Infinity,explanation=q.explanation??'';
 if(m.kind==='closest')best=Math.min(...m.submissions.map(x=>Math.abs(Math.round(x.value*1000)-Math.round(q.target*1000))));
 if(m.kind==='majority'){for(const x of m.submissions)counts[x.value]++;const max=Math.max(...counts),leaders=counts.reduce((a,x,i)=>x===max?[...a,i]:a,[]);if(max>0&&leaders.length===1)winnerIndex=leaders[0];explanation=winnerIndex===null?'Нет единственного самого популярного выбора.':'Самый популярный выбор: '+q.options[winnerIndex]+'.'}
 const answers=g.eligibleIds.map(id=>{const p=g.players.find(x=>x.id===id),a=m.submissions.find(x=>x.playerId===id);let correct=false;if(a){correct=m.kind==='closest'?Math.abs(Math.round(a.value*1000)-Math.round(q.target*1000))===best:m.kind==='majority'?winnerIndex!==null&&a.value===winnerIndex:a.value===q.answerIndex}const points=correct?(m.kind==='closest'?300:m.kind==='majority'?150:200):0;p.score+=points;return {playerId:id,name:p.name,guess:a?.value??null,correct,submitted:!!a,points}});
 m.result={...(m.kind==='closest'?{target:q.target}:m.kind==='majority'?{winnerIndex,counts}:{answerIndex:q.answerIndex}),explanation,answers};transition(g,'miniReveal',now+8000);
}
function miniView(g,me,now){
 if(!['mini','miniReveal'].includes(g.phase)||!g.mini)return null;
 const m=g.mini,q=miniTask(g),mem=m.kind==='memory',show=m.stage==='answer',revealed=g.phase==='miniReveal',a=me&&m.submissions.find(x=>x.playerId===me.id);
 if(m.kind==='memo'){const row=me&&m.memoRows.find(x=>x.playerId===me.id),locked=!!row&&memoLocked(g,row,now),first=row&&(row.second===null||locked)?row.first:null,second=locked?row.second:null;return {kind:'memo',title:MINI_TITLES.memo,prompt:'Найдите одинаковые пары',stage:'answer',seconds:45,progress:m.memoRows.map(r=>({id:r.playerId,name:g.players.find(p=>p.id===r.playerId).name,matches:r.matched.length/2})),submittedCount:m.submissions.length,totalEligible:g.eligibleIds.length,...(row&&!revealed?{cards:m.board.map((face,id)=>({id,matched:row.matched.includes(id),...(row.matched.includes(id)||id===first||id===second?{face}:{})})),matches:row.matched.length/2,flipId:row.flipId??0,selected:first===null?0:locked?2:1,locked,lockRemainingMs:locked?Math.max(0,g.deadline-now-row.hideRemaining):0}:{} )}}
 if(m.kind==='sequence'){const idx=m.subroundIndex,length=SEQUENCE_LENGTHS[idx],duration=SEQUENCE_INTRO+SEQUENCE_STEP*length;const startedAt=g.deadline-duration,elapsed=now-startedAt-SEQUENCE_INTRO,step=Math.floor(elapsed/SEQUENCE_STEP),visible=g.phase==='mini'&&!show&&step>=0&&step<length&&elapsed-step*SEQUENCE_STEP<650;return {kind:m.kind,title:MINI_TITLES[m.kind],prompt:show?'Повторите последовательность':'Запомните порядок символов',stage:m.stage,subround:idx+1,totalSubrounds:3,length,symbols:SEQUENCE_SYMBOLS.map(x=>({...x})),stepMs:SEQUENCE_STEP,introMs:SEQUENCE_INTRO,seconds:show?SEQUENCE_SECONDS[idx]:Math.ceil(duration/1000),...(g.phase==='mini'&&!show?{currentSymbol:visible?m.patterns[idx][step]:null,step:Math.max(-1,Math.min(length-1,step)),visibleUntil:visible?startedAt+SEQUENCE_INTRO+step*SEQUENCE_STEP+650:null}:{}),submittedCount:m.submissions.length,totalEligible:g.eligibleIds.length,...(show&&!revealed&&a?{myAnswer:[...a.value]}:{})}}
 if(m.kind==='odd'||m.kind==='math'){const idx=m.subroundIndex,t=m.tasks[idx];return {kind:m.kind,title:MINI_TITLES[m.kind],prompt:m.kind==='odd'?'Найдите лишний символ':t.prompt,stage:'answer',subround:idx+1,totalSubrounds:3,seconds:SEQUENCE_SECONDS[idx],...(m.kind==='odd'?{gridSize:t.gridSize,cells:t.cells.map(x=>({...x}))}:{options:t.options.slice()}),submittedCount:m.submissions.length,totalEligible:g.eligibleIds.length,...(a&&!revealed?{myAnswer:a.value}:{})};}
 return {kind:m.kind,title:MINI_TITLES[m.kind],prompt:mem&&!show?'Запомните слова по порядку.':q.prompt,stage:m.stage,seconds:mem?(show?20:12):m.kind==='blitz'?20:30,unit:q.unit??'',...(q.options&&show?{options:[...q.options]}:{}),...(mem&&(!show||revealed)?{words:[...q.words]}:{}),submittedCount:m.submissions.length,totalEligible:g.eligibleIds.length,...(a?{myAnswer:a.value}:{})};
}
export function advanceAutoGame(g,now=Date.now()){
 if(g.phase==='category'&&modeVoters(g).length>=modeNeeded(g)){switchMode(g,now)}
 else if(g.phase==='category'&&(now>=g.deadline||(everybody(g,g.votes)||questionRank(g)[0]?.count>g.eligibleIds.length/2)))pickQuestion(g,now);
 else if(g.phase==='roulette'&&now>=g.deadline){const q=questionChoices(g).find(x=>x.id===g.roulette.winnerId)?.q;req(q,'Вопрос недоступен.');openQuestion(g,q,now)}
 else if(g.phase==='question'&&(now>=g.deadline||everybody(g,g.answers)))reveal(g,now);
 else if(g.phase==='reveal'&&now>=g.deadline){if(g.round%3===0)beginMiniVote(g,now);else if(g.round>=g.totalRounds||!available(g).length)transition(g,'finished',null);else beginVote(g,now)}
 else if(g.phase==='miniVote'&&(now>=g.deadline||wonVote(g,g.miniVotes??[],miniRank(g))))beginMini(g,now,miniRank(g)[0].id);
 else if(g.phase==='mini'){
  if(g.mini.stage==='memorize'&&now>=g.deadline){g.mini.stage='answer';transition(g,'mini',now+(g.mini.kind==='sequence'?SEQUENCE_SECONDS[g.mini.subroundIndex]*1000:20000))}
  else if(g.mini.stage==='answer'&&(now>=g.deadline||everybody(g,g.mini.submissions))){if(g.mini.kind==='memo')revealMemo(g,now);else if(CHALLENGE_KINDS.has(g.mini.kind))finishChallengeSubround(g,now);else revealMini(g,now)}
 }
 else if(g.phase==='miniReveal'&&now>=g.deadline){if(miniOnly(g))beginMiniOnlyRound(g,now);else if(g.round>=g.totalRounds||!available(g).length)transition(g,'finished',null);else beginVote(g,now)}
 return g;
}
export function startAutoGame(g,now=Date.now(),rounds,mode='mix'){req(g.phase==='lobby','Игра уже началась.');req(activePlayers(g).length>0,'Сначала дождитесь хотя бы одного игрока.');req(['mix','mini-only'].includes(mode),'Выберите режим.',400);if(rounds===undefined&&mode==='mini-only')rounds=5;if(rounds!==undefined){req([5,10,15,25].includes(rounds),'Выберите 5, 10, 15 или 25 вопросов.',400);g.totalRounds=rounds}g.mode=mode;if(miniOnly(g))beginMiniOnlyRound(g,now);else beginVote(g,now);return g}
export function applyAutoAction(g,a,token,now=Date.now()){
 advanceAutoGame(g,now);const p=player(g,token);req(p&&p.active!==false,'Сначала войдите в игру.',403);
 req(a&&Number.isInteger(a.phaseId)&&a.phaseId===g.phaseId,'Этот этап уже закончился.');
 if(a.action==='ready'){
  req(g.phase==='lobby','Игра уже началась.');req(!p.ready,'Вы уже готовы.');p.ready=true;
 }else if(a.action==='vote'){
  req(g.phase==='category'&&isEligible(g,p),'Голосование недоступно.');req(!g.votes.some(x=>x.playerId===p.id),'Голос уже принят.');
  const id=legacyVote(g,a.value);req(id,'Выберите доступный вопрос.',400);g.votes.push({playerId:p.id,value:id});
 }else if(a.action==='modevote'){
  req(g.phase==='category'&&!miniOnly(g)&&isEligible(g,p),'Голосование недоступно.');g.modeVotes??=[];req(!g.modeVotes.includes(p.id),'Голос уже принят.');g.modeVotes.push(p.id);
 }else if(a.action==='minivote'){
  req(g.phase==='miniVote'&&isEligible(g,p),'Голосование недоступно.');g.miniVotes??=[];req(!g.miniVotes.some(x=>x.playerId===p.id),'Голос уже принят.');req(miniChoices(g).some(x=>x.id===a.value),'Выберите доступную мини-игру.',400);g.miniVotes.push({playerId:p.id,value:a.value});
 }else if(a.action==='answer'){
  req(g.phase==='question'&&isEligible(g,p),'Ответ недоступен.');req(!g.answers.some(x=>x.playerId===p.id),'Ответ уже принят.');
  req(bounded(a.value,160)&&tidy(a.value).length>0,'Введите ответ до 160 символов.',400);g.answers.push({playerId:p.id,value:a.value.trim()});
  if(current(g).answers.some(v=>tidy(v)===tidy(a.value))){g.revision++;reveal(g,now);return g;}
 }else if(a.action==='memoflip'){
  req(g.phase==='mini'&&g.mini.kind==='memo'&&isEligible(g,p),'Мемо сейчас недоступно.');memoFlip(g,p,a.value,now);
 }else if(a.action==='minianswer'){
  req(g.phase==='mini'&&g.mini.stage==='answer'&&g.mini.kind!=='memo'&&isEligible(g,p),'Мини-раунд недоступен.');req(!g.mini.submissions.some(x=>x.playerId===p.id),'Ответ уже принят.');
  const value=a.value;req(g.mini.kind==='sequence'?Array.isArray(value)&&value.length===SEQUENCE_LENGTHS[g.mini.subroundIndex]&&value.every(v=>Number.isInteger(v)&&v>=0&&v<=3):g.mini.kind==='odd'?Number.isInteger(value)&&value>=0&&value<g.mini.tasks[g.mini.subroundIndex].cells.length:g.mini.kind==='closest'?typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<=1e9&&Number(value.toFixed(3))===value:Number.isInteger(value)&&value>=0&&value<=3,'Некорректный вариант ответа.',400);g.mini.submissions.push({playerId:p.id,value:g.mini.kind==='sequence'?[...value]:value});
 }else if(a.action==='again'){
  req(g.phase==='finished','Игра ещё продолжается.');g.againIds??=[];req(!g.againIds.includes(p.id),'Ваш голос уже принят.');g.againIds.push(p.id);
  if(g.againIds.filter(id=>activeIds(g).includes(id)).length>activePlayers(g).length/2){repeat(g,now);return g}
 }else throw new AutoError(400,'Неизвестное действие.');
 g.revision++;return advanceAutoGame(g,now);
}
export function leaveAutoGame(g,token,now=Date.now()){
 advanceAutoGame(g,now);const p=player(g,token);req(p&&p.active!==false,'Игрок не найден.',403);
 if(g.phase==='lobby'){g.players=g.players.filter(x=>x.id!==p.id)}
 else{
  p.active=false;
  const submitted=g.phase==='category'?g.votes.some(x=>x.playerId===p.id):g.phase==='miniVote'?(g.miniVotes??[]).some(x=>x.playerId===p.id):g.phase==='question'?g.answers.some(x=>x.playerId===p.id):g.phase==='mini'?!!g.mini?.submissions.some(x=>x.playerId===p.id):false;
  if(!submitted&&['category','roulette','question','miniVote','mini'].includes(g.phase))g.eligibleIds=g.eligibleIds.filter(id=>id!==p.id);
  if(g.phase==='finished'&&(g.againIds??[]).filter(id=>activeIds(g).includes(id)).length>activePlayers(g).length/2){repeat(g,now);return g}
 }
 g.revision++;return advanceAutoGame(g,now);
}
export function viewAutoGame(g,token='',now=Date.now()){
 advanceAutoGame(g,now);const me=player(g,token),q=current(g),reveal=g.phase==='reveal'||g.phase==='finished';
 const mini=miniView(g,me,now);
 const players=g.players.map(({id,name,score,correct,ready,active})=>({id,name,score,correct,ready,active:active!==false})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'ru'));
 return {code:g.code,phase:g.phase,phaseId:g.phaseId,revision:g.revision,serverTime:now,deadline:g.deadline,round:g.round,totalRounds:g.totalRounds,mode:g.mode??'mix',modeVotes:g.phase==='category'?modeVoters(g).length:0,modeNeeded:g.phase==='category'?modeNeeded(g):0,completedRounds:miniOnly(g)?(['miniVote','mini'].includes(g.phase)?Math.max(0,g.round-1):g.round):g.phase==='lobby'?0:g.phase==='category'||g.phase==='roulette'||g.phase==='question'?Math.max(0,g.round-1):g.round,nextBonusIn:miniOnly(g)?0:g.phase==='miniVote'||g.phase==='mini'||g.phase==='miniReveal'?0:3-(Math.max(0,g.phase==='category'||g.phase==='roulette'||g.phase==='question'?g.round-1:g.round)%3),packTitle:packFor(g).title,packId:packFor(g).id,players,activeCount:activePlayers(g).length,
  me:me?{id:me.id,name:me.name,active:me.active!==false,ready:me.ready,again:(g.againIds??[]).includes(me.id),eligible:isEligible(g,me),...(mini?.kind==='memo'&&Number.isInteger(mini.flipId)?{memo:{flipId:mini.flipId}}:{}),modeVoted:(g.modeVotes??[]).includes(me.id),voted:g.votes.some(v=>v.playerId===me.id),miniVoted:(g.miniVotes??[]).some(v=>v.playerId===me.id),...(g.phase==='miniVote'&&(g.miniVotes??[]).some(v=>v.playerId===me.id)?{myMiniVote:(g.miniVotes??[]).find(v=>v.playerId===me.id).value}:{}),answered:g.phase==='mini'||g.phase==='miniReveal'?!!g.mini?.submissions.some(v=>v.playerId===me.id):g.answers.some(v=>v.playerId===me.id),...(mini&&'myAnswer' in mini?{myAnswer:mini.myAnswer}:{}),...(g.phase==='category'&&g.votes.some(v=>v.playerId===me.id)?{myVote:g.votes.find(v=>v.playerId===me.id).value}:{}),...(g.phase==='question'&&g.answers.some(v=>v.playerId===me.id)?{myAnswer:g.answers.find(v=>v.playerId===me.id).value}:{})}:null,
  roulette:g.phase==='roulette'?{choices:g.roulette.choices.map(x=>({...x})),winnerId:g.roulette.winnerId}:null,
  categories:g.phase==='category'?packFor(g).categories.map(c=>({id:c.id,title:c.title,remaining:c.questions.filter(q=>!g.used.includes(q.id)).length,questions:c.questions.map(q=>({id:q.id,points:q.points,used:g.used.includes(q.id)}))})):[],miniChoices:g.phase==='miniVote'?miniChoices(g):[],miniVoteCount:g.phase==='miniVote'?(g.miniVotes??[]).length:0,
  againCount:g.phase==='finished'?(g.againIds??[]).filter(id=>activeIds(g).includes(id)).length:0,againNeeded:Math.floor(activePlayers(g).length/2)+1,voteCount:g.phase==='category'?g.votes.length:0,answerCount:g.phase==='question'?g.answers.length:0,totalEligible:g.eligibleIds.length,
  question:g.phase==='question'||reveal&&q?{id:q.id,category:categoryFor(g,q).title,text:q.question,points:q.points}:null,
  mini,miniResult:g.phase==='miniReveal'&&g.mini?.result?{...g.mini.result,answers:g.mini.result.answers.map(r=>({...r}))}:null,
  result:reveal&&g.result?{answer:g.result.answer,explanation:g.result.explanation,answers:g.result.answers.map(r=>({...r}))}:null
 };
}
