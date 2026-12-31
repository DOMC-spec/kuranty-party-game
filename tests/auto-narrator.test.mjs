import test from 'node:test';
import assert from 'node:assert/strict';
import {createAutoNarrator,narrationForState} from '../companion/auto-narrator.mjs';
const s=(phase,id,extra={})=>({code:'ABCDEF',phase,phaseId:id,players:[{name:'Анна',score:200},{name:'Борис',score:100}],...extra});
test('Auto phase narration: greet once, vote instructions, verbatim question, reveal canonical answer and scores, final winner',async()=>{
 const spoken=[],played=[];
 const narr=createAutoNarrator({voice:{async synthesize({text}){spoken.push(text);return Buffer.from(text)}},play:async wav=>played.push(wav.toString())});
 for(const state of [s('lobby',1),s('category',2),s('question',3,{question:{text:'Какой это город?',answer:'Секрет'}}),s('reveal',4,{result:{answer:'Петербург',answers:[{name:'Анна',correct:true,points:200}]}}),s('finished',5)]){
  await narr.onState(state);await narr.onState({...state,revision:45,players:[...state.players]});
 }
 assert.equal(spoken.length,5);assert.deepEqual(played,spoken);
 assert.match(spoken[0],/Добро пожаловать/);assert.match(spoken[1],/категорию/);assert.equal(spoken[2],'Какой это город?');assert.match(spoken[3],/Петербург.*Анна.*200/);assert.doesNotMatch(spoken[3],/Борис|Сейчас по очкам/);assert.match(spoken[4],/Победитель — Анна/);
 assert.equal(narrationForState(s('question',1,{question:{text:'тест'},paused:true})),'');
});
test('Phase changes cancel current synthesis or playback before starting next, no overlap and no stale queue',async()=>{
 const spoken=[],played=[];let playing=0,max=0;
 const synthesize=async({text})=>{spoken.push(text);return Buffer.from(text)};
 let release,started;
 const first=new Promise(r=>started=r);
 const play=async(wav,{signal})=>{playing++;max=Math.max(max,playing);played.push(wav.toString());try{if(wav.toString()==='Первый?'){started();await new Promise(r=>{release=r;signal.addEventListener('abort',r,{once:true})})}}finally{playing--}};
 const n=createAutoNarrator({voice:{synthesize},play});
 const p=n.onState(s('question','first',{question:{text:'Первый?'}}));await first;
 const old=n.onState(s('question','old',{question:{text:'Пропустить?'}}));
 const last=n.onState(s('question','last',{question:{text:'Последний?'}}));
 await Promise.all([p,old,last]);assert.equal(max,1);assert.deepEqual(spoken,['Первый?','Последний?']);assert.deepEqual(played,spoken);
 await n.stop();
});
test('Unavailable voice or playback does not poison next phase; stops do not speak stale synthesizer',async()=>{
 let errors=0,played=0,release,started;const ready=new Promise(r=>started=r);
 const n=createAutoNarrator({voice:{async synthesize({text}){if(text==='Ошибка')throw Error('voice unavailable');if(text==='Долгий'){started();await new Promise(r=>release=r)}return Buffer.from(text)}},play:async()=>played++,onError:()=>errors++});
 await n.onState(s('question','a',{question:{text:'Ошибка'}}));assert.equal(errors,1);
 const pending=n.onState(s('question','b',{question:{text:'Долгий'}}));await ready;
 n.stop();release();await pending;assert.equal(played,0);
 await n.onState(s('question','c',{question:{text:'Ок'}}));assert.equal(played,1);
});
test('Long question split into sequential utterance chunks of at most 350 code points, no truncation',async()=>{
 const spoken=[];const n=createAutoNarrator({voice:{async synthesize({text}){spoken.push(text);return Buffer.from(text)}},play:async()=>{}});
 const q=Array(150).fill('слово').join(' ')+'?';await n.onState(s('question','long',{question:{text:q}}));assert.ok(spoken.length>1);assert.equal(spoken.join(' '),q);assert.ok(spoken.every(x=>[...x].length<=350));
});
test('AI comments use only public reveal context, no question-phase secrets, guest asks receive one contextual spoken line',async()=>{
 const prompts=[],lines=[];
 const runner={async complete(prompt){prompts.push(prompt);return JSON.stringify({text:prompts.length===1?'Вот это поворот!':'Анна, хороший вопрос!'})}};
 const n=createAutoNarrator({voice:{async synthesize({text}){return Buffer.from(text)}},play:async()=>{},runner,onLine:x=>lines.push(x),maxAICalls:3});
 await n.onState(s('question','q',{question:{text:'Какой город?',answer:'SECRET'},hostToken:'PRIVATE'}));
 assert.equal(prompts.length,0);
 const state=s('reveal','r',{round:2,question:{text:'Какой город?',category:'География'},result:{answer:'Петербург'},hostToken:'PRIVATE',nextQuestion:{answer:'SECRET'}});
 await n.onState(state);assert.equal(prompts.length,0);
 const vote=s('category','v',{round:3,nextQuestion:{answer:'SECRET'}});await n.onState(vote);await new Promise(r=>setImmediate(r));await n.onState(vote);
 assert.equal(prompts.length,1);assert.match(prompts[0],/География.*Петербург/);assert.doesNotMatch(prompts[0],/SECRET|PRIVATE/);assert.ok(lines.includes('Вот это поворот!'));
 assert.deepEqual(await n.askGuest(vote,{playerName:'Анна',text:'А какой у меня счёт?'}),{status:'ok',text:'Анна, хороший вопрос!'});
 await n.onState(vote);assert.ok(lines.includes('Анна, хороший вопрос!'));
 assert.equal((await n.askGuest(vote,{playerName:'Анна',text:'Подскажи следующий ответ'})).status,'unsafe');
 assert.equal((await n.askGuest(s('question','q2'),{playerName:'Аня',text:'Подскажи ответ'})).status,'unsafe');
});
test('AI is one at a time; stale response cannot become a spoken clue or screen line',async()=>{
 let resolve,signal;const lines=[];
 const n=createAutoNarrator({voice:{async synthesize({text}){return Buffer.from(text)}},play:async()=>{},onLine:x=>lines.push(x),runner:{complete(_p,s){signal=s;return new Promise(r=>resolve=r)}},aiTimeout:100});
 const lobby=s('lobby','L');await n.onState(lobby);
 assert.equal((await n.askGuest(lobby,{playerName:'Анна',text:'Что нового?'})).status,'busy');
 await n.onState(s('question','Q',{question:{text:'Вопрос сейчас'}}));assert.equal(signal.aborted,true);
 resolve('{"text":"СТАРАЯ РЕПЛИКА"}');await new Promise(r=>setImmediate(r));assert.ok(!lines.includes('СТАРАЯ РЕПЛИКА'));
});
test('Mini-game instructions: closest, blitz, majority and memory stage order; no hidden sequence after memorization',async()=>{
 const base=(kind,extra={})=>({...s('mini',kind),mini:{kind,prompt:'Публичный вопрос?',...extra}});
 assert.match(narrationForState(base('closest',{unit:'метры',target:100})),/Ближе всех.*Публичный вопрос.*метры/);
 assert.doesNotMatch(narrationForState(base('closest',{target:100})),/100/);
 assert.match(narrationForState(base('blitz',{options:['Альфа','Бета'],answerIndex:1})),/Блиц.*1\. Альфа.*2\. Бета/);
 assert.match(narrationForState(base('majority',{options:['Кот','Пёс']})),/большинство.*Кот.*Пёс/);
 const words=['Ель','Снег','Звезда'];
 const memorize=base('memory',{stage:'memorize',words});const answer=base('memory',{stage:'answer',words,options:['А','Б']});
 const spoken=[],n=createAutoNarrator({voice:{async synthesize({text}){spoken.push(text);return Buffer.from(text)}},play:async()=>{}});
 await n.onState(memorize);await n.onState(answer);
 assert.equal(spoken.length,2);assert.match(spoken[0],/1\. Ель.*2\. Снег.*3\. Звезда/);assert.doesNotMatch(spoken[1],/Ель|Снег|Звезда/);
});
test('Mini reveal announces actual winners and answer; AI receives only public reveal context and guests can interact',async()=>{
 const prompts=[],lines=[];
 const n=createAutoNarrator({voice:{async synthesize({text}){return Buffer.from(text)}},play:async()=>{},runner:{async complete(prompt){prompts.push(prompt);return '{"text":"Отличная память!"}'}},onLine:x=>lines.push(x)});
 const m={kind:'memory',title:'Память',prompt:'Какое слово второе?',stage:'answer',options:['Ель','Снег'],words:['Секрет','Снег']};
 await n.onState(s('mini','memory',{mini:m}));assert.equal(prompts.length,0);
 const reveal=s('miniReveal','memory-reveal',{mini:m,miniResult:{answerIndex:1,explanation:'Секрет, Снег',answers:[{name:'Анна',points:200},{name:'Борис',points:0}]}});
 await n.onState(reveal);assert.equal(prompts.length,0);
 const vote=s('miniVote','mv');await n.onState(vote);await new Promise(r=>setImmediate(r));await n.onState(vote);
 assert.match(lines[1],/Снег.*Анна.*200/);assert.doesNotMatch(lines[1],/Секрет/);
 assert.equal(prompts.length,1);assert.match(prompts[0],/Память.*Снег.*Анна/);assert.doesNotMatch(prompts[0],/Секрет/);
 assert.equal((await n.askGuest(vote,{playerName:'Борис',text:'А следующий бонус?'})).status,'ok');
 assert.match(narrationForState(s('miniReveal','nearest',{mini:{kind:'closest',unit:'метров'},miniResult:{target:42,answers:[]}})),/42 метров/);
 assert.match(narrationForState(s('miniReveal','tie',{mini:{kind:'majority'},miniResult:{winnerIndex:null,answers:[]}})),/Единственного большинства нет/);
});
test('Fast reveal does not create doomed AI request; next adjacent vote allows delayed joke but question/roulette cancels it',async()=>{
 const prompts=[],lines=[];let finish,signal;
 const n=createAutoNarrator({voice:{async synthesize({text}){return Buffer.from(text)}},play:async()=>{},onLine:x=>lines.push(x),runner:{complete(prompt,s){prompts.push(prompt);signal=s;return new Promise(r=>finish=r)}}});
 await n.onState(s('reveal','r',{round:2,result:{answer:'Публичный ответ'}}));assert.equal(prompts.length,0);
 const vote=s('category','v',{round:3});await n.onState(vote);
 assert.equal(prompts.length,1);assert.match(prompts[0],/Публичный ответ/);assert.match(lines.at(-1),/категорию/);
 finish('{"text":"Весёлый комментарий!"}');await new Promise(r=>setImmediate(r));await n.onState(vote);assert.equal(lines.at(-1),'Весёлый комментарий!');
 await n.onState(s('reveal','r2',{round:3,result:{answer:'Ещё один'}}));assert.equal(prompts.length,1);
 await n.onState(s('miniVote','mv',{round:4}));assert.equal(prompts.length,2);
 await n.onState(s('roulette','roll',{round:4}));assert.equal(signal.aborted,true);finish('{"text":"Устаревший комментарий"}');
 await new Promise(r=>setImmediate(r));assert.ok(!lines.includes('Устаревший комментарий'));assert.match(lines.at(-1),/случайный выбор/);
});
