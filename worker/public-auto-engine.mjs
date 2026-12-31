import {PACKS} from './questions.mjs';
// Public automatic room engine: isolated scope for concatenating Worker build.
export const publicAutoEngine=(()=>{
const defaultIndex=Math.max(0,PACKS.findIndex(p=>p.id==='family'));
const packFor=g=>PACKS.find(p=>p.id===g.packId)??PACKS[defaultIndex];
const nextAutoPackId=g=>PACKS[(PACKS.indexOf(packFor(g))+1)%PACKS.length].id;
const roomMode=g=>g.mode==='mini-only'?'mini-only':'mix';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>alphabet[b&31]).join('');
const key=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const valid=(v)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const equal=(a,b)=>{if(!valid(a)||!valid(b))return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const randomInt=n=>{const limit=0x100000000-0x100000000%n;let x;do{x=crypto.getRandomValues(new Uint32Array(1))[0]}while(x>=limit);return x%n};
class AutoError extends Error{constructor(status,message){super(message);this.status=status}}
const req=(ok,msg,status=409)=>{if(!ok)throw new AutoError(status,msg)};
const tidy=s=>s.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/gu,' ');
const bounded=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\x00-\x1f]/.test(s);
const MINI_KINDS=['closest','blitz','memory','majority','sequence','odd','math','memo'];
const MINI_TITLES={closest:'Ближе всех',blitz:'Блиц',memory:'Память',majority:'Совпадение',sequence:'Повтори последовательность',odd:'Лишний символ',math:'Быстрый счёт',memo:'Мемо: снежинки'};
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
const SEQUENCE_LENGTHS=[4,6,8],SEQUENCE_SLOT=1500,SEQUENCE_VISIBLE=1100;
const SEQUENCE_SYMBOLS=[
 {id:0,label:'Круг',shape:'circle',color:'#f36c84'},
 {id:1,label:'Квадрат',shape:'square',color:'#f6c756'},
 {id:2,label:'Треугольник',shape:'triangle',color:'#62c7a6'},
 {id:3,label:'Ромб',shape:'diamond',color:'#ba9bf0'}
];
const sequence=Array.from({length:8},(_,id)=>({id}));
const odd=Array.from({length:8},(_,id)=>({id})),math=Array.from({length:8},(_,id)=>({id}));
const memo=Array.from({length:8},(_,id)=>({id}));
const MINI_BANK={closest,blitz,memory,majority,sequence,odd,math,memo};
const MINI_INFO={closest:{description:'Назовите число, ближайшее к ответу.',points:300},blitz:{description:'Выберите правильный вариант из четырёх.',points:200},memory:{description:'Запомните слова и ответьте на вопрос.',points:200},majority:{description:'Угадайте самый популярный вариант.',points:150},sequence:{description:'Повторите 3 цветные последовательности из 4, 6 и 8 символов. 300/200/100 за места, ничья делит место.',points:300},odd:{description:'В трёх сетках найдите единственную отличающуюся форму. Точность определяет места.',points:300},math:{description:'Решите три примера с нарастающей сложностью. Побеждает точность, не скорость.',points:300},memo:{description:'Откройте две скрытые снежинки и соберите как можно больше одинаковых пар за 45 секунд.',points:300}};
const miniOnlyKinds=['memory','majority','sequence','odd','math','memo'];
const miniChoices=g=>(roomMode(g)==='mini-only'?miniOnlyKinds:MINI_KINDS).filter(k=>(g.miniUsed??[]).filter(x=>x.kind===k).length<MINI_BANK[k].length).map(k=>({id:k,title:MINI_TITLES[k],...MINI_INFO[k],rule:MINI_INFO[k].description}));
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
const modeEligible=g=>g.eligibleIds.filter(id=>activeIds(g).includes(id));
const modeBallots=g=>(g.modeVotes??[]).filter(id=>modeEligible(g).includes(id));
const modeMajority=g=>modeBallots(g).length>modeEligible(g).length/2;
const player=(g,t)=>g.players.find(p=>equal(t,p.token));
const everybody=(g,list)=>g.eligibleIds.length>0&&g.eligibleIds.every(id=>list.some(x=>x.playerId===id));
function transition(g,phase,deadline){g.phase=phase;g.phaseId++;g.revision++;g.deadline=deadline}
function newAutoGame(now=Date.now(),{rounds=15,packId,randomPack=false}={}){
 req(Number.isFinite(now),'Некорректное время.',400);req(Number.isInteger(rounds)&&rounds>=1&&rounds<=25,'От 1 до 25 раундов.',400);
 const chosenIndex=packId!==undefined?PACKS.findIndex(p=>p.id===packId):randomPack?randomInt(PACKS.length):defaultIndex;req(chosenIndex>=0,'Неизвестный набор вопросов.',400);
 return {version:1,code:code(),packId:PACKS[chosenIndex].id,packIndex:chosenIndex,mode:'mix',modeVotes:[],modeSwitched:false,ordinaryRoundsCompleted:0,phase:'lobby',phaseId:1,revision:1,deadline:null,paused:false,remainingMs:null,pausedBy:null,voiceEnabled:false,midnight:null,readyEarliest:null,readyLatest:null,round:0,totalRounds:rounds,players:[],eligibleIds:[],votes:[],answers:[],againIds:[],miniUsed:[],sequenceHistory:[],skillHistory:[],memoHistory:[],miniVotes:[],mini:null,used:[],questionId:null,result:null};
}
function joinAutoGame(g,name,now=Date.now()){
 advanceAutoGame(g,now);req(!g.midnight?.active,'Сейчас новогоднее поздравление.');req(g.phase!=='finished','Игра завершена.');req(activePlayers(g).length<20&&g.players.length<100,'За столом уже 20 игроков.');
 req(bounded(name,24)&&tidy(name).length>0,'Введите имя до 24 символов.',400);name=name.trim();
 req(!g.players.some(p=>tidy(p.name)===tidy(name)),'Это имя уже занято.');
 const p={id:key().slice(0,20),token:key(),name,active:true,ready:false,score:0,correct:0};g.players.push(p);g.revision++;
 return {id:p.id,token:p.token};
}
function repeat(g,now){
 g.packIndex=(PACKS.indexOf(packFor(g))+1)%PACKS.length;g.packId=PACKS[g.packIndex].id;g.round=0;g.used=[];g.againIds=[];g.modeVotes=[];g.modeSwitched=false;g.ordinaryRoundsCompleted=0;g.miniUsed=[];g.sequenceHistory=[];g.skillHistory=[];g.memoHistory=[];g.mini=null;for(const p of g.players){p.score=0;p.correct=0;p.ready=true}
 if(roomMode(g)==='mini-only')beginStandaloneMiniVote(g,now);else beginVote(g,now);
}
function beginVote(g,now){
 g.eligibleIds=activeIds(g);g.votes=[];g.modeVotes=[];g.answers=[];g.questionId=null;g.result=null;g.mini=null;g.roulette=null;
 g.round++;transition(g,'category',now+45000);
}
function openQuestion(g,q,now){g.eligibleIds=g.eligibleIds.filter(id=>activeIds(g).includes(id));g.questionId=q.id;g.used.push(q.id);g.answers=[];g.roulette=null;transition(g,g.voiceEnabled?'reading':'question',now+(g.voiceEnabled?35000:30000))}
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
function beginStandaloneMiniVote(g,now){
 if(!miniChoices(g).length){transition(g,'finished',null);return}
 g.round++;g.modeVotes=[];g.votes=[];g.answers=[];g.roulette=null;beginMiniVote(g,now);
}
function switchToMiniOnly(g,now){
 g.ordinaryRoundsCompleted=Math.max(0,g.round-1);g.mode='mini-only';g.modeSwitched=true;g.round=0;g.totalRounds=5;beginStandaloneMiniVote(g,now);
}
function beginMiniVote(g,now){g.miniVotes=[];g.eligibleIds=activeIds(g);g.questionId=null;g.result=null;g.mini=null;transition(g,'miniVote',now+45000)}
function makeSequence(g,length){
 const used=g.sequenceHistory??(g.sequenceHistory=[]);
 for(let attempt=0;attempt<256;attempt++){
  const pattern=[];for(let i=0;i<length;i++){const last=pattern.at(-1),n=randomInt(i?3:4);pattern.push(i&&n>=last?n+1:n)}
  const key=pattern.join('');if(!used.includes(key)){used.push(key);return pattern}
 }
 // Exhaustive fallback makes uniqueness independent of the random draw.
 for(let n=0;n<4**length;n++){const pattern=Array.from({length},(_,i)=>(n>>>(2*i))&3);if(pattern.some((v,i)=>i>0&&v===pattern[i-1]))continue;const key=pattern.join('');if(!used.includes(key)){used.push(key);return pattern}}
 throw new AutoError(500,'Не удалось подготовить последовательность.');
}
function sequenceAnswerSeconds(length){return length===4?20:length===6?25:30}
function startSequenceSubround(g,now,subround){
 const m=g.mini;m.subround=subround;m.stage='memorize';m.pattern=makeSequence(g,SEQUENCE_LENGTHS[subround-1]);m.submissions=[];
 g.eligibleIds=m.entrants.filter(id=>activeIds(g).includes(id));
 transition(g,'mini',now+m.pattern.length*SEQUENCE_SLOT);
}
function finishSequenceSubround(g,now){
 const m=g.mini,L=m.pattern.length;
 for(const id of m.entrants){const total=m.totals.find(t=>t.playerId===id),submission=m.submissions.find(a=>a.playerId===id);const matches=submission?submission.value.reduce((sum,v,i)=>sum+Number(v===m.pattern[i]),0):0;total.matches+=matches;total.lastMatches=matches;if(submission)total.submittedRounds++}
 // Remove secret pattern as soon as the answer stage closes; history contains
 // raw keys but is private and is never part of a view.
 m.pattern=null;
 if(m.subround<SEQUENCE_LENGTHS.length){startSequenceSubround(g,now,m.subround+1);return}
 const levels=[...new Set(m.totals.map(t=>t.matches).filter(n=>n>0))].sort((a,b)=>b-a);
 const answers=m.totals.map(t=>{const p=g.players.find(x=>x.id===t.playerId),rank=t.matches>0?levels.indexOf(t.matches)+1:null,points=rank!==null?([300,200,100][rank-1]??0):0;p.score+=points;return {playerId:p.id,name:p.name,correctPositions:t.matches,totalPositions:18,rank,points,submittedRounds:t.submittedRounds,correct:t.matches>0,submitted:t.submittedRounds>0}}).sort((a,b)=>b.correctPositions-a.correctPositions||a.name.localeCompare(b.name,'ru'));
 m.result={maxMatches:18,explanation:'За три попытки: 18 позиций. Места 1–3 получают 300/200/100; одинаковые результаты делят место, 0 совпадений — 0 очков.',answers};transition(g,'miniReveal',now+8000);
}
const skillKind=k=>k==='odd'||k==='math';
const skillSeconds=r=>[15,18,20][r-1];
function newSkillChallenge(g,kind,round){
 const history=g.skillHistory??(g.skillHistory=[]);
 for(let attempt=0;attempt<256;attempt++){
  let challenge,key;
  if(kind==='odd'){
   const gridSize=round+2,count=gridSize**2,base=randomInt(4),n=randomInt(3),other=n>=base?n+1:n,answerIndex=randomInt(count),tiles=Array(count).fill(base);tiles[answerIndex]=other;
   key='odd:'+tiles.join('');challenge={prompt:'Найдите единственный символ, отличающийся по форме.',gridSize,tiles,answerIndex};
  }else{
   const a=round===1?randomInt(19)+2:randomInt(11)+2,b=round===1?randomInt(19)+2:randomInt(11)+2,c=randomInt(19)+2;
   const answer=round===1?a+b:round===2?a*b:a*b+c,prompt=round===1?`${a} + ${b} = ?`:round===2?`${a} × ${b} = ?`:`${a} × ${b} + ${c} = ?`;
   const choices=[answer];while(choices.length<4){const d=randomInt(13)-6,n=answer+d;if(n>=0&&!choices.includes(n))choices.push(n)}
   for(let i=3;i>0;i--){const j=randomInt(i+1);[choices[i],choices[j]]=[choices[j],choices[i]]}
   key='math:'+prompt;challenge={prompt,options:choices.map(String),answerIndex:choices.indexOf(answer)};
  }
  if(!history.includes(key)){history.push(key);return challenge}
 }
 throw new AutoError(500,'Не удалось подготовить задание.');
}
function startSkillSubround(g,now,round){
 const m=g.mini;m.subround=round;m.stage='answer';m.challenge=newSkillChallenge(g,m.kind,round);m.submissions=[];
 g.eligibleIds=m.entrants.filter(id=>activeIds(g).includes(id));transition(g,'mini',now+skillSeconds(round)*1000);
}
function finishSkillSubround(g,now){
 const m=g.mini;
 for(const id of m.entrants){const total=m.totals.find(t=>t.playerId===id),submission=m.submissions.find(a=>a.playerId===id),matches=Number(!!submission&&submission.value===m.challenge.answerIndex);total.matches+=matches;total.lastMatches=matches;if(submission)total.submittedRounds++}
 m.challenge=null;if(m.subround<3){startSkillSubround(g,now,m.subround+1);return}
 const levels=[...new Set(m.totals.map(t=>t.matches).filter(n=>n>0))].sort((a,b)=>b-a);
 const answers=m.totals.map(t=>{const p=g.players.find(x=>x.id===t.playerId),rank=t.matches>0?levels.indexOf(t.matches)+1:null,points=rank!==null?([300,200,100][rank-1]??0):0;p.score+=points;return {playerId:p.id,name:p.name,correctPositions:t.matches,totalPositions:3,rank,points,submittedRounds:t.submittedRounds,correct:t.matches>0,submitted:t.submittedRounds>0}}).sort((a,b)=>b.correctPositions-a.correctPositions||a.name.localeCompare(b.name,'ru'));
 m.result={maxMatches:3,explanation:'Три задания: учитывается только число правильных ответов. Места 1–3 получают 300/200/100, одинаковый результат делит место, 0 верных — 0 очков.',answers};transition(g,'miniReveal',now+8000);
}
function skillView(g,me){
 const m=g.mini,q=m.challenge,own=me&&m.totals.find(t=>t.playerId===me.id),answer=me&&m.submissions.find(x=>x.playerId===me.id);
 return {kind:m.kind,title:MINI_TITLES[m.kind],prompt:q?.prompt??'Итоги трёх заданий.',stage:'answer',subround:m.subround,totalSubrounds:3,seconds:skillSeconds(m.subround),...(q&&m.kind==='odd'?{tiles:[...q.tiles],gridSize:q.gridSize,symbols:SEQUENCE_SYMBOLS.map(x=>({...x}))}:{}),...(q&&m.kind==='math'?{options:[...q.options]}:{}),submittedCount:m.submissions.length,totalEligible:g.eligibleIds.length,...(own?{myTotal:own.matches,myRoundMatches:own.lastMatches}:{}),...(answer?{myAnswer:answer.value}:{})};
}
const MEMO_MS=45000,MEMO_LOCK_MS=800;
const MEMO_SYMBOLS=[
 {id:0,label:'Шестилучевая снежинка',glyph:'❄'},
 {id:1,label:'Кристальная снежинка',glyph:'❅'},
 {id:2,label:'Пушистая снежинка',glyph:'❆'},
 {id:3,label:'Шестиконечная звезда',glyph:'✶'},
 {id:4,label:'Восьмилучевая звезда',glyph:'✷'},
 {id:5,label:'Лучистая звезда',glyph:'✸'},
 {id:6,label:'Звезда-иголочка',glyph:'✹'},
 {id:7,label:'Резная звезда',glyph:'✺'}
];
function newMemoLayout(g){
 const history=g.memoHistory??(g.memoHistory=[]);
 for(let attempt=0;attempt<64;attempt++){
  const layout=Array.from({length:16},(_,i)=>i%8);for(let i=15;i>0;i--){const j=randomInt(i+1);[layout[i],layout[j]]=[layout[j],layout[i]]}
  const key=layout.join('');if(!history.includes(key)){history.push(key);return layout}
 }
 throw new AutoError(500,'Не удалось подготовить поле Мемо.');
}
const memoElapsed=(g,now)=>Math.max(0,Math.min(MEMO_MS,MEMO_MS-(g.deadline-now)));
function startMemo(g,now){
 const m=g.mini;m.layout=newMemoLayout(g);m.memoPlayers=g.eligibleIds.map(playerId=>({playerId,matched:[],first:null,second:null,lockElapsed:null,flipId:0}));transition(g,'mini',now+MEMO_MS);
}
function settleMemo(g,now){
 const elapsed=memoElapsed(g,now);let changed=false;
 for(const p of g.mini.memoPlayers){if(p.lockElapsed!==null&&elapsed>=p.lockElapsed){p.first=null;p.second=null;p.lockElapsed=null;changed=true}}
 if(changed)g.revision++;
}
function flipMemo(g,p,a,now){
 req(g.phase==='mini'&&g.mini?.kind==='memo'&&isEligible(g,p),'Мемо недоступно.');
 const m=g.mini,own=m.memoPlayers.find(x=>x.playerId===p.id),index=a.value;
 req(own,'Мемо недоступно.');req(Number.isInteger(index)&&index>=0&&index<16,'Выберите закрытую карточку.',400);
 req(Number.isInteger(a.flipId)&&a.flipId===own.flipId,'Этот ход уже принят или устарел.');
 req(own.lockElapsed===null,'Дождитесь закрытия непарных карточек.');
 req(!own.matched.includes(index)&&own.first!==index&&own.second!==index,'Эта карточка уже открыта.');
 if(own.first===null)own.first=index;
 else if(m.layout[own.first]===m.layout[index]){own.matched.push(own.first,index);own.first=null;own.second=null}
 else{own.second=index;own.lockElapsed=memoElapsed(g,now)+MEMO_LOCK_MS}
 own.flipId++;
}
function finishMemo(g,now){
 const m=g.mini,levels=[...new Set(m.memoPlayers.map(p=>p.matched.length/2).filter(n=>n>0))].sort((a,b)=>b-a);
 const answers=m.memoPlayers.map(t=>{const p=g.players.find(x=>x.id===t.playerId),pairs=t.matched.length/2,rank=pairs>0?levels.indexOf(pairs)+1:null,points=rank!==null?([300,200,100][rank-1]??0):0;p.score+=points;return {playerId:p.id,name:p.name,pairs,correctPositions:pairs,totalPositions:8,rank,points,correct:pairs>0,submitted:t.flipId>0}}).sort((a,b)=>b.pairs-a.pairs||a.name.localeCompare(b.name,'ru'));
 m.result={maxMatches:8,explanation:'До 8 пар. Места 1–3 получают 300/200/100 очков, одинаковые результаты делят место, 0 пар — 0 очков.',answers};m.layout=null;for(const p of m.memoPlayers){p.first=null;p.second=null;p.lockElapsed=null}transition(g,'miniReveal',now+8000);
}
function memoView(g,me,now){
 const m=g.mini,own=me&&m.memoPlayers.find(t=>t.playerId===me.id),active=g.phase==='mini',visible=active&&!g.paused&&!g.midnight?.active&&Number.isFinite(g.deadline);
 const progress=m.memoPlayers.map(t=>({playerId:t.playerId,name:g.players.find(p=>p.id===t.playerId)?.name??'',pairs:t.matched.length/2})).sort((a,b)=>b.pairs-a.pairs||a.name.localeCompare(b.name,'ru'));
 return {kind:'memo',title:MINI_TITLES.memo,prompt:'Открывайте по две карточки и собирайте одинаковые пары.',stage:'answer',seconds:45,gridSize:4,maxPairs:8,symbols:MEMO_SYMBOLS.map(x=>({...x})),progress,submittedCount:progress.filter(p=>p.pairs===8).length,totalEligible:g.eligibleIds.length,...(own?{myPairs:own.matched.length/2,flipId:own.flipId,lockedUntil:visible&&own.lockElapsed!==null?now+Math.max(0,own.lockElapsed-memoElapsed(g,now)):null}:{}),...(own&&active&&me.active!==false?{cards:Array.from({length:16},(_,index)=>{const matched=own.matched.includes(index),open=visible&&(matched||own.first===index||own.second===index);return {index,matched,open,face:open?m.layout[index]:null}})}:{})};
}
function beginMini(g,now,kind){
 g.eligibleIds=g.eligibleIds.filter(id=>activeIds(g).includes(id));g.miniUsed??=[];const bank=MINI_BANK[kind];
 const used=g.miniUsed.filter(x=>x.kind===kind).map(x=>x.index),index=bank.findIndex((_,i)=>!used.includes(i));
 g.miniUsed.push({kind,index:index<0?0:index});g.mini={kind,index:index<0?0:index,stage:kind==='memory'?'memorize':'answer',submissions:[],result:null};g.questionId=null;g.result=null;
 if(kind==='memo'){startMemo(g,now);return}
 if(kind==='sequence'||skillKind(kind)){g.mini.entrants=[...g.eligibleIds];g.mini.totals=g.eligibleIds.map(playerId=>({playerId,matches:0,lastMatches:null,submittedRounds:0}));if(kind==='sequence')startSequenceSubround(g,now,1);else startSkillSubround(g,now,1);return}
 transition(g,'mini',now+(kind==='memory'?12000:kind==='blitz'?20000:30000));
}
function revealMini(g,now){
 const m=g.mini,q=miniTask(g),counts=[0,0,0,0];let winnerIndex=null,best=Infinity,explanation=q.explanation??'';
 if(m.kind==='closest')best=Math.min(...m.submissions.map(x=>Math.abs(Math.round(x.value*1000)-Math.round(q.target*1000))));
 if(m.kind==='majority'){for(const x of m.submissions)counts[x.value]++;const max=Math.max(...counts),leaders=counts.reduce((a,x,i)=>x===max?[...a,i]:a,[]);if(max>0&&leaders.length===1)winnerIndex=leaders[0];explanation=winnerIndex===null?'Нет единственного самого популярного выбора.':'Самый популярный выбор: '+q.options[winnerIndex]+'.'}
 const answers=g.eligibleIds.map(id=>{const p=g.players.find(x=>x.id===id),a=m.submissions.find(x=>x.playerId===id);let correct=false;if(a){correct=m.kind==='closest'?Math.abs(Math.round(a.value*1000)-Math.round(q.target*1000))===best:m.kind==='majority'?winnerIndex!==null&&a.value===winnerIndex:a.value===q.answerIndex}const points=correct?(m.kind==='closest'?300:m.kind==='majority'?150:200):0;p.score+=points;return {playerId:id,name:p.name,guess:a?.value??null,correct,submitted:!!a,points}});
 m.result={...(m.kind==='closest'?{target:q.target}:m.kind==='majority'?{winnerIndex,counts}:{answerIndex:q.answerIndex}),explanation,answers};transition(g,'miniReveal',now+8000);
}
function sequenceView(g,me,now){
 const m=g.mini,L=SEQUENCE_LENGTHS[m.subround-1],memo=m.stage==='memorize',active=memo&&g.phase==='mini'&&!g.paused&&!g.midnight?.active&&Number.isFinite(g.deadline);
 const elapsed=active?Math.max(0,Math.min(L*SEQUENCE_SLOT-1,L*SEQUENCE_SLOT-(g.deadline-now))):0,step=Math.floor(elapsed/SEQUENCE_SLOT)+1;
 const visible=active&&elapsed%SEQUENCE_SLOT<SEQUENCE_VISIBLE,symbol=visible?m.pattern?.[step-1]:null;
 const own=me&&m.totals.find(t=>t.playerId===me.id),answer=me&&m.submissions.find(x=>x.playerId===me.id);
 return {kind:'sequence',title:MINI_TITLES.sequence,prompt:memo?'Запомните символы по порядку.':'Повторите последовательность в правильном порядке.',stage:m.stage,subround:m.subround,totalSubrounds:3,sequenceLength:L,length:L,slotMs:SEQUENCE_SLOT,visibleMs:SEQUENCE_VISIBLE,seconds:memo?L*SEQUENCE_SLOT/1000:sequenceAnswerSeconds(L),symbols:SEQUENCE_SYMBOLS.map(x=>({...x})),step:active?step:null,currentSymbol:symbol??null,submittedCount:m.submissions.length,totalEligible:g.eligibleIds.length,...(own?{myTotal:own.matches,myRoundMatches:own.lastMatches}:{}),...(answer?{myAnswer:[...answer.value]}:{})};
}
function miniView(g,me,now){
 if(!['mini','miniReveal'].includes(g.phase)||!g.mini)return null;
 const m=g.mini;if(m.kind==='memo')return memoView(g,me,now);if(m.kind==='sequence')return sequenceView(g,me,now);if(skillKind(m.kind))return skillView(g,me);const q=miniTask(g),mem=m.kind==='memory',show=m.stage==='answer',revealed=g.phase==='miniReveal',a=me&&m.submissions.find(x=>x.playerId===me.id);
 return {kind:m.kind,title:MINI_TITLES[m.kind],prompt:mem&&!show?'Запомните слова по порядку.':q.prompt,stage:m.stage,seconds:mem?(show?20:12):m.kind==='blitz'?20:30,unit:q.unit??'',...(q.options&&show?{options:[...q.options]}:{}),...(mem&&((!show&&!g.paused&&!g.midnight?.active)||revealed)?{words:[...q.words]}:{}),submittedCount:m.submissions.length,totalEligible:g.eligibleIds.length,...(a?{myAnswer:a.value}:{})};
}
function advanceMidnight(g,now){
 const m=g.midnight;if(!m||m.done)return false;
 if(!m.active&&now>=m.start){
  // Absolute window, even if the first poll arrives late. ArmedAt avoids
  // charging time before a room was started inside the show.
  const freezeAt=Math.max(m.start,m.armedAt);
  m.savedRemaining=!g.paused&&Number.isFinite(g.deadline)?Math.max(0,g.deadline-freezeAt):null;
  if(m.savedRemaining!==null)g.deadline=null;
  m.active=true;g.phaseId++;g.revision++;
 }
 if(m.active&&now>=m.end){
  m.active=false;m.done=true;
  if(!g.paused&&m.savedRemaining!==null)g.deadline=m.end+m.savedRemaining;
  m.savedRemaining=null;g.phaseId++;g.revision++;
 }
 return m.active;
}
function advanceAutoGame(g,now=Date.now()){
 if(advanceMidnight(g,now)||g.paused)return g;
 if(g.phase==='category'&&roomMode(g)==='mix'&&modeMajority(g))switchToMiniOnly(g,now);
 else if(g.phase==='category'&&(now>=g.deadline||(everybody(g,g.votes)||questionRank(g)[0]?.count>g.eligibleIds.length/2)))pickQuestion(g,now);
 else if(g.phase==='roulette'&&now>=g.deadline){const q=questionChoices(g).find(x=>x.id===g.roulette.winnerId)?.q;req(q,'Вопрос недоступен.');openQuestion(g,q,now)}
 else if(g.phase==='reading'&&now>=g.deadline){transition(g,'question',now+30000)}
 else if(g.phase==='question'&&(now>=g.deadline||everybody(g,g.answers)))reveal(g,now);
 else if(g.phase==='reveal'&&now>=g.deadline){if(g.round%3===0)beginMiniVote(g,now);else if(g.round>=g.totalRounds||!available(g).length)transition(g,'finished',null);else beginVote(g,now)}
 else if(g.phase==='miniVote'&&(now>=g.deadline||wonVote(g,g.miniVotes??[],miniRank(g))))beginMini(g,now,miniRank(g)[0].id);
 else if(g.phase==='mini'){
  if(g.mini.kind==='memo'){settleMemo(g,now);if(now>=g.deadline||(g.eligibleIds.length>0&&g.eligibleIds.every(id=>g.mini.memoPlayers.find(p=>p.playerId===id)?.matched.length===16)))finishMemo(g,now)}
  else if(g.mini.stage==='memorize'&&now>=g.deadline){g.mini.stage='answer';transition(g,'mini',now+(g.mini.kind==='sequence'?sequenceAnswerSeconds(g.mini.pattern.length)*1000:20000))}
  else if(g.mini.stage==='answer'&&(now>=g.deadline||everybody(g,g.mini.submissions))){if(g.mini.kind==='sequence')finishSequenceSubround(g,now);else if(skillKind(g.mini.kind))finishSkillSubround(g,now);else revealMini(g,now)}
 }
 else if(g.phase==='miniReveal'&&now>=g.deadline){if(roomMode(g)==='mini-only'){if(g.round>=g.totalRounds||!miniChoices(g).length)transition(g,'finished',null);else beginStandaloneMiniVote(g,now)}else if(g.round>=g.totalRounds||!available(g).length)transition(g,'finished',null);else beginVote(g,now)}
 return g;
}
function startAutoGame(g,now=Date.now(),rounds,voice,midnightAt,mode){req(g.phase==='lobby','Игра уже началась.');req(activePlayers(g).length>0,'Сначала дождитесь хотя бы одного игрока.');if(mode!==undefined)req(['mix','mini-only'].includes(mode),'Неизвестный режим игры.',400);if(midnightAt!==undefined&&midnightAt!==null)req(Number.isSafeInteger(midnightAt)&&midnightAt>=now-45000&&midnightAt<=now+86400000,'Некорректное время полуночи.',400);if(rounds!==undefined){req([5,10,15,25].includes(rounds),'Выберите 5, 10, 15 или 25 вопросов.',400);g.totalRounds=rounds}if(voice!==undefined){req(typeof voice==='boolean','Некорректная настройка озвучки.',400);g.voiceEnabled=voice}if(midnightAt!==undefined){g.midnight=midnightAt===null?null:{at:midnightAt,start:midnightAt-10000,end:midnightAt+45000,armedAt:now,active:false,done:false,savedRemaining:null}}g.mode=mode??roomMode(g);if(g.mode==='mini-only'){if(rounds===undefined)g.totalRounds=5;beginStandaloneMiniVote(g,now)}else beginVote(g,now);return advanceAutoGame(g,now)}
function finishAutoReading(g,phaseId,now=Date.now()){advanceAutoGame(g,now);req(Number.isInteger(phaseId)&&phaseId===g.phaseId,'Этот этап уже закончился.');req(!g.paused&&!g.midnight?.active&&g.phase==='reading','Чтение вопроса уже завершено или приостановлено.');transition(g,'question',now+30000);return g}
function pauseActor(g,actor){
 if(actor?.host===true)return {id:'host',name:'Ведущий',role:'host'};
 const p=player(g,actor?.token);req(p&&p.active!==false,'Сначала войдите в игру.',403);return {id:p.id,name:p.name,role:'player'};
}
function pauseAutoGame(g,phaseId,now=Date.now(),actor){
 const owner=pauseActor(g,actor);
 advanceAutoGame(g,now);req(Number.isInteger(phaseId)&&phaseId===g.phaseId,'Этот этап уже закончился.');
 req(!g.paused&&!g.midnight?.active&&Number.isFinite(g.deadline)&&g.deadline>now,'Таймер уже остановлен или не запущен.');
 g.remainingMs=g.deadline-now;g.deadline=null;g.paused=true;g.pausedBy=owner;g.phaseId++;g.revision++;return g;
}
function resumeAutoGame(g,phaseId,now=Date.now(),actor){
 const owner=pauseActor(g,actor);
 advanceAutoGame(g,now);req(Number.isInteger(phaseId)&&phaseId===g.phaseId,'Этот этап уже закончился.');
 req(g.paused&&!g.midnight?.active&&Number.isFinite(g.remainingMs)&&g.remainingMs>0,'Игра не на паузе.');
 req(owner.role==='host'||g.pausedBy?.id===owner.id,'Возобновить может инициатор паузы или ведущий.',403);
 g.deadline=now+g.remainingMs;g.remainingMs=null;g.paused=false;g.pausedBy=null;g.phaseId++;g.revision++;return advanceAutoGame(g,now);
}
function applyAutoAction(g,a,token,now=Date.now()){
 advanceAutoGame(g,now);const p=player(g,token);req(p&&p.active!==false,'Сначала войдите в игру.',403);
 req(a&&Number.isInteger(a.phaseId)&&a.phaseId===g.phaseId,'Этот этап уже закончился.');req(!g.paused&&!g.midnight?.active,'Игра на паузе. Дождитесь продолжения.');
 if(a.action==='ready'){
  req(g.phase==='lobby','Игра уже началась.');req(!p.ready,'Вы уже готовы.');p.ready=true;
 }else if(a.action==='vote'){
  req(g.phase==='category'&&isEligible(g,p),'Голосование недоступно.');req(!g.votes.some(x=>x.playerId===p.id),'Голос уже принят.');
  const id=legacyVote(g,a.value);req(id,'Выберите доступный вопрос.',400);g.votes.push({playerId:p.id,value:id});
 }else if(a.action==='modevote'){
  req(g.phase==='category'&&roomMode(g)==='mix'&&isEligible(g,p),'Смена режима недоступна.');req(a.value===undefined||a.value==='mini-only','Неизвестный режим игры.',400);g.modeVotes??=[];req(!g.modeVotes.includes(p.id),'Голос уже принят.');g.modeVotes.push(p.id);
 }else if(a.action==='minivote'){
  req(g.phase==='miniVote'&&isEligible(g,p),'Голосование недоступно.');g.miniVotes??=[];req(!g.miniVotes.some(x=>x.playerId===p.id),'Голос уже принят.');req(miniChoices(g).some(x=>x.id===a.value),'Выберите доступную мини-игру.',400);g.miniVotes.push({playerId:p.id,value:a.value});
 }else if(a.action==='answer'){
  req(g.phase==='question'&&isEligible(g,p),'Ответ недоступен.');req(!g.answers.some(x=>x.playerId===p.id),'Ответ уже принят.');
  req(bounded(a.value,160)&&tidy(a.value).length>0,'Введите ответ до 160 символов.',400);g.answers.push({playerId:p.id,value:a.value.trim()});
  if(current(g).answers.some(v=>tidy(v)===tidy(a.value))){g.revision++;reveal(g,now);return g;}
 }else if(a.action==='memoflip'){
  flipMemo(g,p,a,now);
 }else if(a.action==='minianswer'){
  req(g.phase==='mini'&&g.mini.kind!=='memo'&&g.mini.stage==='answer'&&isEligible(g,p),'Мини-раунд недоступен.');req(!g.mini.submissions.some(x=>x.playerId===p.id),'Ответ уже принят.');
  const value=a.value;req(g.mini.kind==='sequence'?Array.isArray(value)&&value.length===g.mini.pattern.length&&value.every(v=>Number.isInteger(v)&&v>=0&&v<=3):g.mini.kind==='odd'?Number.isInteger(value)&&value>=0&&value<g.mini.challenge.tiles.length:g.mini.kind==='closest'?typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<=1e9&&Number(value.toFixed(3))===value:Number.isInteger(value)&&value>=0&&value<=3,'Некорректный вариант ответа.',400);g.mini.submissions.push({playerId:p.id,value:Array.isArray(value)?[...value]:value});
 }else if(a.action==='again'){
  req(g.phase==='finished','Игра ещё продолжается.');g.againIds??=[];req(!g.againIds.includes(p.id),'Ваш голос уже принят.');g.againIds.push(p.id);
  if(g.againIds.filter(id=>activeIds(g).includes(id)).length>activePlayers(g).length/2){repeat(g,now);return g}
 }else throw new AutoError(400,'Неизвестное действие.');
 g.revision++;return advanceAutoGame(g,now);
}
function leaveAutoGame(g,token,now=Date.now()){
 advanceAutoGame(g,now);req(!g.midnight?.active,'Сейчас новогоднее поздравление.');const p=player(g,token);req(p&&p.active!==false,'Игрок не найден.',403);
 if(g.phase==='lobby'){g.players=g.players.filter(x=>x.id!==p.id)}
 else{
  p.active=false;
  const submitted=g.phase==='category'?g.votes.some(x=>x.playerId===p.id):g.phase==='miniVote'?(g.miniVotes??[]).some(x=>x.playerId===p.id):g.phase==='question'?g.answers.some(x=>x.playerId===p.id):g.phase==='mini'?!!g.mini?.submissions.some(x=>x.playerId===p.id):false;
  if(!submitted&&['category','roulette','reading','question','miniVote','mini'].includes(g.phase))g.eligibleIds=g.eligibleIds.filter(id=>id!==p.id);
  if(g.phase==='finished'&&(g.againIds??[]).filter(id=>activeIds(g).includes(id)).length>activePlayers(g).length/2){repeat(g,now);return g}
 }
 g.revision++;return advanceAutoGame(g,now);
}
function viewAutoGame(g,token='',now=Date.now()){
 advanceAutoGame(g,now);const me=player(g,token),q=current(g),reveal=g.phase==='reveal'||g.phase==='finished';
 const mini=miniView(g,me,now);
 const miniOnly=roomMode(g)==='mini-only',completed=g.phase==='lobby'?0:miniOnly?(['miniVote','mini'].includes(g.phase)?Math.max(0,g.round-1):g.round):(['category','roulette','reading','question'].includes(g.phase)?Math.max(0,g.round-1):g.round);
 const players=g.players.map(({id,name,score,correct,ready,active})=>({id,name,score,correct,ready,active:active!==false})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'ru'));
 return {code:g.code,phase:g.phase,phaseId:g.phaseId,revision:g.revision,serverTime:now,deadline:g.deadline,paused:!!g.paused,remainingMs:g.paused?g.remainingMs:null,pausedBy:g.paused&&g.pausedBy?{...g.pausedBy}:null,voiceEnabled:!!g.voiceEnabled,midnight:g.midnight?{at:g.midnight.at,start:g.midnight.start,end:g.midnight.end,active:g.midnight.active,done:g.midnight.done}:null,round:g.round,totalRounds:g.totalRounds,completedRounds:completed,nextBonusIn:miniOnly||['miniVote','mini','miniReveal'].includes(g.phase)?0:3-(completed%3),mode:roomMode(g),modeSwitched:!!g.modeSwitched,ordinaryRoundsCompleted:miniOnly?(g.ordinaryRoundsCompleted??0):completed,modeVoteCount:g.phase==='category'&&!miniOnly?modeBallots(g).length:0,modeVoteNeeded:g.phase==='category'&&!miniOnly?Math.floor(modeEligible(g).length/2)+1:0,packTitle:miniOnly?'Мини-игры':packFor(g).title,packId:packFor(g).id,players,activeCount:activePlayers(g).length,
  me:me?{id:me.id,name:me.name,active:me.active!==false,ready:me.ready,again:(g.againIds??[]).includes(me.id),eligible:isEligible(g,me),voted:g.votes.some(v=>v.playerId===me.id),miniVoted:(g.miniVotes??[]).some(v=>v.playerId===me.id),modeVoted:g.phase==='category'&&modeBallots(g).includes(me.id),...(g.phase==='miniVote'&&(g.miniVotes??[]).some(v=>v.playerId===me.id)?{myMiniVote:(g.miniVotes??[]).find(v=>v.playerId===me.id).value}:{}),answered:g.phase==='mini'||g.phase==='miniReveal'?g.mini?.kind==='memo'?g.mini.memoPlayers.some(p=>p.playerId===me.id&&p.matched.length===16):!!g.mini?.submissions.some(v=>v.playerId===me.id):g.answers.some(v=>v.playerId===me.id),...(mini&&'myAnswer' in mini?{myAnswer:mini.myAnswer}:{}),...(g.phase==='category'&&g.votes.some(v=>v.playerId===me.id)?{myVote:g.votes.find(v=>v.playerId===me.id).value}:{}),...(g.phase==='question'&&g.answers.some(v=>v.playerId===me.id)?{myAnswer:g.answers.find(v=>v.playerId===me.id).value}:{})}:null,
  roulette:g.phase==='roulette'?{choices:g.roulette.choices.map(x=>({...x})),winnerId:g.roulette.winnerId}:null,
  categories:g.phase==='category'?packFor(g).categories.map(c=>({id:c.id,title:c.title,remaining:c.questions.filter(q=>!g.used.includes(q.id)).length,questions:c.questions.map(q=>({id:q.id,points:q.points,used:g.used.includes(q.id)}))})):[],miniChoices:g.phase==='miniVote'?miniChoices(g):[],miniVoteCount:g.phase==='miniVote'?(g.miniVotes??[]).length:0,
  againCount:g.phase==='finished'?(g.againIds??[]).filter(id=>activeIds(g).includes(id)).length:0,againNeeded:Math.floor(activePlayers(g).length/2)+1,voteCount:['category','roulette'].includes(g.phase)?g.votes.length:0,answerCount:g.phase==='question'?g.answers.length:0,totalEligible:g.eligibleIds.length,
  question:g.phase==='reading'||g.phase==='question'||reveal&&q?{id:q.id,category:categoryFor(g,q).title,text:q.question,points:q.points}:null,
  mini,miniResult:g.phase==='miniReveal'&&g.mini?.result?{...g.mini.result,answers:g.mini.result.answers.map(r=>({...r}))}:null,
  result:reveal&&g.result?{answer:g.result.answer,explanation:g.result.explanation,answers:g.result.answers.map(r=>({...r}))}:null
 };
}

return {AutoError,newAutoGame,joinAutoGame,startAutoGame,advanceAutoGame,applyAutoAction,leaveAutoGame,viewAutoGame,pauseAutoGame,resumeAutoGame,finishAutoReading,nextAutoPackId};
})();
