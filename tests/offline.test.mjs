import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../offline.html',import.meta.url),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function setup(storage=new Map()){
  const themeAttrs={};
  const nodes=Object.fromEntries(['#app','#fullscreen','#notice','#mini-player','#mini-value','#custom-title','#custom-lines','#save-status','#rename-player','#rename-name','#player-tools'].map(id=>[id,{innerHTML:'',value:'',style:{},addEventListener(){},focus(){}}]));
  const c=vm.createContext({document:{documentElement:{setAttribute(k,v){themeAttrs[k]=v}},querySelector(s){return nodes[s]??null}},window:{addEventListener(){}},console,setInterval(){},setTimeout(){},clearTimeout(){},assert,TextEncoder,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},confirm:()=>true});
  vm.runInContext(script,c);
  return {nodes,storage,themeAttrs,run:s=>vm.runInContext(s,c)};
}
test('offline file has zero external assets and mini-game buttons',()=>{
  assert.doesNotMatch(html,/<(?:script|link)[^>]+(?:src|href)=/i);
  const {run}=setup();
  run(`add('Анна');add('Борис');go('start');assert(app.innerHTML.includes('Ближе всех'));assert(app.innerHTML.includes('Блиц'))`);
});
test('closest: validated decimal form, private submissions, reveal, shared first place, return',()=>{
  const {nodes,run}=setup();
  run(`add('Анна');add('Борис');go('start');timed=false;go('startmini');assert(g.mini.deadline===Number.MAX_SAFE_INTEGER);
  assert(!app.innerHTML.includes('525 600'));assert(!app.innerHTML.includes('525600'));
  assert(viewGame(g,host).mini.target===undefined);assert(viewGame(g,host).mini.results===undefined);`);
  nodes['#mini-player'].value=run('g.players[0].id');nodes['#mini-value'].value='5,1234';
  run(`assert(!submitMiniForm({dataset:{mini:g.mini.id}}));assert(g.mini.guesses.length===0)`);
  nodes['#mini-value'].value='525 599,5';
  run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}));assert(!app.innerHTML.includes('525 599'));
  assert(!submitMiniForm({dataset:{mini:g.mini.id}}));assert(g.mini.guesses.length===1)`);
  nodes['#mini-player'].value=run('g.players[1].id');nodes['#mini-value'].value='525600.5';
  run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}));assert(!app.innerHTML.includes('525600.5'));
  go('minireveal',{miniId:g.mini.id});assert(g.players.every(p=>p.score===300));assert(app.innerHTML.includes('Правильный ответ'));assert(app.innerHTML.includes('525'));assert(!go('minireveal',{miniId:g.mini.id}));assert(g.players.every(p=>p.score===300));
  go('miniback',{miniId:g.mini.id});assert(g.phase==='board')`);
});
test('blitz: options visible but correctness hidden, private entry, award correct guess, preserve scores',()=>{
  const {nodes,run}=setup();
  run(`add('Анна');add('Борис');go('start');go('startblitz');
  assert(app.innerHTML.includes('Тромбон'));assert(!app.innerHTML.includes('mini-option winner'));assert(!app.innerHTML.includes('Тромбон — медный'));
  assert(viewGame(g,host).mini.answerIndex===undefined);assert(g.mini.deadline>Date.now());`);
  nodes['#mini-player'].value=run('g.players[0].id');nodes['#mini-value'].value='';
  run(`assert(!submitMiniForm({dataset:{mini:g.mini.id}}));assert(g.mini.guesses.length===0)`);
  nodes['#mini-value'].value='0';
  run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}));assert(!app.innerHTML.includes('mini-option winner'))`);
  nodes['#mini-player'].value=run('g.players[1].id');nodes['#mini-value'].value='2';
  run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}));go('minireveal',{miniId:g.mini.id});assert(app.innerHTML.includes('mini-option winner'));
  assert(g.players[0].score===0&&g.players[1].score===200);assert(app.innerHTML.includes('Тромбон — медный'));
  go('miniback',{miniId:g.mini.id});go('finish');go('continuepack',{packId:PACKS[1].id});assert(g.players[1].score===200)`);
});
test('majority: two-player minimum, masked form, hidden votes, unique winner and distribution',()=>{
  const {nodes,run}=setup();
  run(`add('Анна');go('start');assert(app.innerHTML.includes('Нужно минимум два игрока'));assert(!go('startmajority'));
  go('reset');add('Борис');add('Вера');go('start');timed=false;go('startmajority');
  assert(g.mini.deadline===Number.MAX_SAFE_INTEGER);assert(app.innerHTML.includes('Совпадение'));assert(app.innerHTML.includes('type="password"'));assert(!app.innerHTML.includes('poll-count'));
  assert(viewGame(g,host).mini.counts===undefined);`);
  nodes['#mini-player'].value=run('g.players[0].id');nodes['#mini-value'].value='0';
  run(`assert(!submitMiniForm({dataset:{mini:g.mini.id}}));assert(g.mini.guesses.length===0)`);
  nodes['#mini-value'].value='2';
  run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}));assert(!app.innerHTML.includes('poll-count'));assert(!submitMiniForm({dataset:{mini:g.mini.id}}));`);
  nodes['#mini-player'].value=run('g.players[1].id');nodes['#mini-value'].value='2';
  run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}))`);
  nodes['#mini-player'].value=run('g.players[2].id');nodes['#mini-value'].value='4';
  run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}));assert(!app.innerHTML.includes('poll-count'));assert(viewGame(g,host).mini.winnerIndex===undefined);
  go('minireveal',{miniId:g.mini.id});assert(g.players[0].score===150&&g.players[1].score===150&&g.players[2].score===0);
  assert(app.innerHTML.includes('Результат голосования'));assert(app.innerHTML.includes('2 из 3'));assert(app.innerHTML.includes('1 из 3'));assert(app.innerHTML.includes('0 из 3'));
  assert(!app.innerHTML.includes('Правильный ответ'));assert(app.innerHTML.includes('mini-option winner'));assert(!go('minireveal',{miniId:g.mini.id}));assert(g.players[0].score===150);
  go('miniback',{miniId:g.mini.id});assert(g.phase==='board')`);
});
test('majority: tie and empty ballot reveal no winner, no bonus and correct zero count',()=>{
  const {nodes,run}=setup();
  run(`add('Анна');add('Борис');go('start');go('startmajority');`);
  nodes['#mini-player'].value=run('g.players[0].id');nodes['#mini-value'].value='1';
  run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}))`);
  nodes['#mini-player'].value=run('g.players[1].id');nodes['#mini-value'].value='2';
  run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}));go('minireveal',{miniId:g.mini.id});
  assert(app.innerHTML.includes('Ничья'));assert(!app.innerHTML.includes('mini-option winner'));assert(g.players.every(p=>p.score===0));
  go('miniback',{miniId:g.mini.id});go('startmajority');go('minireveal',{miniId:g.mini.id});
  assert(app.innerHTML.includes('Нет голосов'));assert(app.innerHTML.includes('0 из 0'));assert(!app.innerHTML.includes('mini-option winner'));assert(g.players.every(p=>p.score===0));`);
});
test('pause: main question and mini freeze, block inputs, resume remaining countdown, no-timer sentinel',()=>{
  const {nodes,run}=setup();
  run(`let fakeNow=1000000;Date.now=()=>fakeNow;
  add('Анна');add('Борис');go('start');const id=viewGame(g,host).board[0].questions[0].id;
  go('select',{questionId:id});go('open');assert(g.deadline===fakeNow+30000);
  fakeNow+=12000;go('pause');assert(g.deadline===null&&g.pausedRemainingMs===18000);assert(app.innerHTML.includes('data-action="resume"'));
  assert(app.innerHTML.includes('Игра на паузе'));assert(!app.innerHTML.includes('data-action="open"'));assert(!go('hostbuzz',{playerId:g.players[0].id}));
  fakeNow+=100000;go('resume');assert(g.deadline===fakeNow+18000);go('hostbuzz',{playerId:g.players[0].id});
  assert(g.phase==='answering');go('pause');assert(!app.innerHTML.includes('data-action="correct"'));
  go('resume');go('correct');go('back');
  go('startblitz');fakeNow+=5000;go('pause',{miniId:g.mini.id});assert(g.mini.deadline===null&&g.pausedRemainingMs===15000);
  assert(!app.innerHTML.includes('id="mini-entry"'));assert(app.innerHTML.includes('Продолжите игру')||app.innerHTML.includes('продолжите игру'));`);
  nodes['#mini-player'].value=run('g.players[0].id');nodes['#mini-value'].value='2';
  run(`assert(!submitMiniForm({dataset:{mini:g.mini.id}}));assert(g.mini.guesses.length===0);fakeNow+=100000;
  go('resume',{miniId:g.mini.id});assert(g.mini.deadline===fakeNow+15000);assert(submitMiniForm({dataset:{mini:g.mini.id}}));
  go('minireveal',{miniId:g.mini.id});go('miniback',{miniId:g.mini.id});timed=false;go('startmini');
  assert(g.mini.deadline===Number.MAX_SAFE_INTEGER);go('pause');fakeNow+=120000;go('resume');assert(g.mini.deadline===Number.MAX_SAFE_INTEGER);`);
});
test('short game: selected length progress, bonus does not count, finish and continue preserve target',()=>{
  const {run}=setup();
  run(`add('Анна');assert(app.innerHTML.includes('Длина партии'));go('settings',{targetQuestions:5});go('start');
  assert(app.innerHTML.includes('Сыграно 0 из 5'));go('startmini');go('minireveal',{miniId:g.mini.id});go('miniback',{miniId:g.mini.id});assert(g.used.length===0);
  const qs=viewGame(g,host).board.flatMap(c=>c.questions).slice(0,5);
  for(const q of qs){go('select',{questionId:q.id});go('reveal');go('back')}
  assert(g.used.length===5&&g.phase==='finished'&&g.settings.targetQuestions===5);
  go('continuepack',{packId:PACKS[1].id});assert(g.settings.targetQuestions===5&&g.used.length===0&&app.innerHTML.includes('Сыграно 0 из 5'));
  go('settings',{targetQuestions:0});assert(app.innerHTML.includes('Сыграно 0 из 25'))`);
});
test('family set is bundled and playable without network',()=>{
  const {run}=setup();
  run(`assert(PACKS.some(p=>p.id==='family'));assert(app.innerHTML.includes('data-pack="family"'));
  add('Семья');go('newpack',{packId:'family'});go('start');
  const q=viewGame(g,host).board[0].questions[0];go('select',{questionId:q.id});assert(app.innerHTML.includes('question'));
  go('reveal');assert(app.innerHTML.includes('verdict'));go('back');assert(g.used.includes(q.id))`);
});
test('custom editor validates, creates a variable board and hides answers before reveal',()=>{
  const {nodes,run}=setup();
  run(`assert(app.innerHTML.includes('Создать собственный набор'));add('Анна')`);
  nodes['#custom-title'].value='Моя игра';nodes['#custom-lines'].value='Неверный формат';
  run(`assert(!submitCustomForm());assert(g.packId!=='custom');assert(customDraft.lines==='Неверный формат')`);
  nodes['#custom-lines'].value='Семья | Первый вопрос | СкрытыйОтвет; синоним | Пояснение\nСемья | Второй вопрос | Другой ответ\nДрузья | Кто пришёл? | Гость';
  run(`assert(submitCustomForm());assert(g.packId==='custom');assert(app.innerHTML.includes('Моя игра'));assert(app.innerHTML.includes('Собственный набор'));
  go('start');assert(app.innerHTML.includes('--cols:2'));assert((app.innerHTML.match(/value-gap/g)||[]).length===1);assert(!app.innerHTML.includes('СкрытыйОтвет'));
  const q=viewGame(g,host).board[0].questions[0];go('select',{questionId:q.id});assert(app.innerHTML.includes('Первый вопрос'));assert(!app.innerHTML.includes('СкрытыйОтвет'));go('open');go('hostbuzz',{playerId:g.players[0].id});go('correct');assert(app.innerHTML.includes('СкрытыйОтвет'));
  go('back');go('finish');assert(app.innerHTML.includes('Продолжить со своими вопросами'));assert(g.players[0].score===100)`);
  nodes['#custom-title'].value='Новый раунд';nodes['#custom-lines'].value='Команда | Разминка? | Да';
  run(`assert(submitCustomForm());assert(g.phase==='board'&&g.packId==='custom');assert(g.players[0].score===100);assert(app.innerHTML.includes('--cols:1'));assert(app.innerHTML.includes('Новый раунд'));assert(app.innerHTML.includes('Сыграно 0 из 1'));const q2=viewGame(g,host).board[0].questions[0];assert(q2.id!==q.id);go('select',{questionId:q2.id});go('reveal');go('back');assert(g.phase==='finished'&&g.players[0].score===100)`);
});
test('custom draft is escaped, invalid HTML is rejected, custom set can be reused after regular game',()=>{
  const {nodes,run}=setup();
  nodes['#custom-title'].value='<img src=x>';nodes['#custom-lines'].value='A | B | C';
  run(`assert(!submitCustomForm());render();assert(app.innerHTML.includes('&lt;img src=x&gt;'));assert(!app.innerHTML.includes('<img src=x>'))`);
  nodes['#custom-title'].value='Тест';nodes['#custom-lines'].value='A | B | C';
  run(`add('Анна');assert(submitCustomForm());go('newpack',{packId:PACKS[0].id});go('start');go('finish');assert(app.innerHTML.includes('data-continue="custom"'));assert(go('continuepack',{packId:'custom'}));assert(g.packId==='custom'&&g.phase==='board');`);
});
test('local autosave restores active round paused with remaining time and handles storage round-trip',()=>{
 const first=setup();
 first.run(`let time=1000000;Date.now=()=>time;add('Анна');add('Борис');go('start');const id=viewGame(g,host).board[0].questions[0].id;go('select',{questionId:id});go('open');go('hostbuzz',{playerId:g.players[1].id});time+=7000;assert(persist());assert(g.deadline-time===23000)`);
 const second=setup(first.storage);
 second.run(`assert(g.phase==='answering'&&g.players.length===2);assert(g.answererId===g.players[1].id);assert(g.pausedRemainingMs===23000&&g.deadline===null);
 assert(app.innerHTML.includes('Продолжить'));go('resume');go('correct');go('back');assert(g.players[1].score===100);assert(g.players[1].correct===1)`);
 const third=setup(second.storage);
 third.run(`assert(g.phase==='board'&&g.used.length===1&&g.players[1].score===100);add('Вера');assert(g.players[2].id==='p3')`);
});
test('JSON reserve preserves custom pack, untimed secret votes, result and draft on reload',async()=>{
 const first=setup();
 first.run(`add('Анна');add('Борис');customDraft={title:'Личное',lines:'Темы | Вопрос | Ответ; Синоним'};go('custompack',customDraft);go('start');timed=false;go('startmajority');go('minihostguess',{miniId:g.mini.id,playerId:g.players[0].id,value:2});assert(persist())`);
 const second=setup(first.storage);
 second.run(`assert(g.customPack.title==='Личное'&&customDraft.lines.includes('Синоним'));assert(g.phase==='mini'&&isPaused(g)&&g.mini.guesses.length===1);assert(!app.innerHTML.includes('poll-count'));
 go('resume');assert(g.mini.deadline===Number.MAX_SAFE_INTEGER);go('minihostguess',{miniId:g.mini.id,playerId:g.players[1].id,value:2});go('minireveal',{miniId:g.mini.id});assert(g.players.every(p=>p.score===150));assert(persist())`);
 const third=setup(second.storage);
 third.run(`assert(g.mini.revealed&&g.players.every(p=>p.score===150));assert(app.innerHTML.includes('2 из 2'));assert(!go('minireveal',{miniId:g.mini.id}));assert(g.players.every(p=>p.score===150))`);
 const raw=third.run('JSON.stringify(makeSnapshot())');
 const imported=setup();
 imported.run(`add('Другой');assert(g.players.length===1)`);
 assert.equal(await imported.run('importSnapshot({size:'+raw.length+',text:async()=>'+JSON.stringify(raw)+'})'),true);
 imported.run(`assert(g.players.length===2&&g.packId==='custom'&&g.mini.revealed);assert(g.players.every(p=>p.score===150))`);
});
test('malformed reserve is rejected without changing game; CSV uses BOM and escapes formulas',async()=>{
 const {run}=setup();
 run(`add('=HYPERLINK("x")');go('start');go('finish');assert(app.innerHTML.includes('Скачать результаты CSV'));
 const csv=resultsCsv(g.players);assert(csv.charCodeAt(0)===65279);assert(csv.includes("'=HYPERLINK"));const j=JSON.parse(JSON.stringify(makeSnapshot()));j.game.players[0].id='<script>';assert.throws(()=>parseSnapshot(JSON.stringify(j)));assert(g.players.length===1)`);
 assert.equal(await run('importSnapshot({size:2,text:async()=>"{]"})'),false);
 run(`assert(g.phase==='finished'&&g.players.length===1);assert.throws(()=>parseSnapshot('x'.repeat(MAX_SAVE+1)))`);
});
test('question serial survives backup and old snapshots without serial migrate from round',()=>{
 const {run}=setup();
 run(`add('Анна');go('start');const q=viewGame(g,host).board[0].questions[0];go('select',{questionId:q.id});
 const snap=JSON.parse(JSON.stringify(makeSnapshot()));
 // Legacy snapshots did not include this field.
 delete snap.game.questionSerial;const legacy=parseSnapshot(JSON.stringify(snap));assert(legacy.g.questionSerial===snap.game.round);
 snap.game.questionSerial=99;const modern=parseSnapshot(JSON.stringify(snap));assert(modern.g.questionSerial===99);adoptSnapshot(modern);assert(viewGame(g,host).questionInstance===99);assert(!go('reveal',{questionInstance:98}));assert(go('reveal',{questionInstance:99}));go('back');go('finish');go('reset');go('start');go('select',{questionId:q.id});assert(viewGame(g,host).questionInstance===100);
 snap.game.questionSerial=-1;assert.throws(()=>parseSnapshot(JSON.stringify(snap)));snap.game.questionSerial=0.5;assert.throws(()=>parseSnapshot(JSON.stringify(snap)))`);
});
test('charades: 2+ players, word hidden until private reveal, fixed 45s, actor rotation and scoring',()=>{
 const {run}=setup();
 run(`let clk=1000000;Date.now=()=>clk;add('Анна');go('start');assert(app.innerHTML.includes('Крокодил'));assert(!go('startcharades'));go('reset');add('Борис');go('start');timed=false;assert(go('startcharades'));
 assert(g.mini.deadline===clk+45000);const firstActor=g.mini.actorId,other=g.players.find(p=>p.id!==firstActor).id;
 const word=viewGame(g,host).mini.word;assert(typeof word==='string'&&word.length>0);assert(!app.innerHTML.includes(word));assert(app.innerHTML.includes('Попросите всех остальных отвернуться'));
 openSecret();assert(app.innerHTML.includes(word));assert(secretMiniId===g.mini.id);closeSecret();assert(!app.innerHTML.includes(word));go('pause',{miniId:g.mini.id});assert(g.mini.deadline===null&&g.pausedRemainingMs===45000);assert(app.innerHTML.includes('Пауза'));
 go('resume',{miniId:g.mini.id});assert(g.mini.deadline===clk+45000);assert(!go('charadesaward',{miniId:g.mini.id,playerId:firstActor}));assert(go('charadesaward',{miniId:g.mini.id,playerId:other}));assert(g.players.every(p=>p.score===150));assert(app.innerHTML.includes(word));assert(!go('charadesaward',{miniId:g.mini.id,playerId:other}));assert(g.players.every(p=>p.score===150));
 go('miniback',{miniId:g.mini.id});go('startcharades');assert(g.mini.actorId!==firstActor);go('minireveal',{miniId:g.mini.id});assert(app.innerHTML.includes('без очков'));assert(g.players.every(p=>p.score===150))`);
});
test('charades reserve migrates old snapshots; restores private active and resolved rounds without double scoring',()=>{
 const {run,storage}=setup();
 run(`let ct=1000000;Date.now=()=>ct;add('Анна');add('Борис');go('start');const old=JSON.parse(JSON.stringify(makeSnapshot()));
 delete old.game.charadesUsed;delete old.game.charadesLastActorId;const legacy=parseSnapshot(JSON.stringify(old));assert(legacy.g.charadesUsed.length===0);assert(legacy.g.charadesLastActorId===null);
 go('startcharades');openSecret();ct+=10000;persist();const raw=JSON.parse(JSON.stringify(makeSnapshot()));raw.game.mini.actorId='p999';assert.throws(()=>parseSnapshot(JSON.stringify(raw)))`);
 const restored=setup(storage);
 restored.run(`assert(g.phase==='mini'&&g.mini.kind==='charades'&&g.pausedRemainingMs===35000);assert(secretMiniId===null);assert(!app.innerHTML.includes(viewGame(g,host).mini.word));assert(g.charadesUsed.includes(g.mini.questionId));
 go('resume',{miniId:g.mini.id});const other=g.players.find(p=>p.id!==g.mini.actorId).id;go('charadesaward',{miniId:g.mini.id,playerId:other});assert(g.players.every(p=>p.score===150));assert(persist())`);
 const revealed=setup(storage);
 revealed.run(`assert(g.mini.revealed&&g.players.every(p=>p.score===150));assert(g.mini.results.length===2);assert(app.innerHTML.includes(viewGame(g,host).mini.word));assert(!go('charadesaward',{miniId:g.mini.id,playerId:g.mini.winnerId}));assert(g.players.every(p=>p.score===150))`);
});
test('mixed mode chooses only unused questions and rotates eligible bonuses after three ordinary questions',()=>{
 const {run}=setup();
 run(`let mixTime=1000000;Date.now=()=>mixTime;add('Анна');add('Борис');go('start');assert(app.innerHTML.includes('✦ Микс'));assert(app.innerHTML.includes('трёх обычных вопросов'));
 const normal=()=>{const before=g.used.length;assert(go('nextmixed',{seed:0}));assert(g.phase==='question');assert(!g.used.includes(g.questionId));go('reveal');go('back');assert(g.used.length===before+1)};
 const bonus=kind=>{const before=g.used.length;assert(go('nextmixed',{seed:0}));assert(g.phase==='mini'&&g.mini.kind===kind);assert(g.lastBonusAt===before);if(kind==='memory'){assert(g.mini.memoryPhase==='memorize');mixTime=g.deadline;assert(go('memoryask',{miniId:g.mini.id}))}go('minireveal',{miniId:g.mini.id});go('miniback',{miniId:g.mini.id});assert(g.used.length===before)};
 for(const kind of ['closest','blitz','majority','charades','memory']){normal();normal();normal();bonus(kind)}
 normal();go('startmini');assert(g.lastBonusAt===16);go('minireveal',{miniId:g.mini.id});go('miniback',{miniId:g.mini.id});normal();normal();normal();bonus('closest');
 go('finish');go('continuepack',{packId:PACKS[1].id});assert(g.lastBonusAt===0&&g.mixCursor===0);normal();normal();normal();bonus('closest')`);
});
test('mixed-mode reserve migrates old snapshots, persists bonus cursor and skips multiplayer-only modes solo',()=>{
 const {run,storage}=setup();
 run(`add('Один');go('start');
 const old=JSON.parse(JSON.stringify(makeSnapshot()));delete old.game.lastBonusAt;delete old.game.mixCursor;
 const legacy=parseSnapshot(JSON.stringify(old));assert(legacy.g.lastBonusAt===0&&legacy.g.mixCursor===0);
 for(let i=0;i<3;i++){go('nextmixed',{seed:i});assert(g.phase==='question');go('reveal');go('back')}
 go('nextmixed',{seed:0});assert(g.mini.kind==='closest');go('minireveal',{miniId:g.mini.id});go('miniback',{miniId:g.mini.id});assert(g.lastBonusAt===3&&g.mixCursor===1);persist()`);
 const next=setup(storage);
 next.run(`assert(g.lastBonusAt===3&&g.mixCursor===1);
 const broken=JSON.parse(JSON.stringify(makeSnapshot()));broken.game.lastBonusAt=99;assert.throws(()=>parseSnapshot(JSON.stringify(broken)));broken.game.lastBonusAt=3;broken.game.mixCursor=5;assert.throws(()=>parseSnapshot(JSON.stringify(broken)));
 let mixTime=1000000;Date.now=()=>mixTime;for(const kind of ['blitz','memory','closest']){for(let i=0;i<3;i++){go('nextmixed',{seed:i});assert(g.phase==='question');go('reveal');go('back')}go('nextmixed',{seed:0});assert(g.mini.kind===kind);if(kind==='memory'){mixTime=g.deadline;assert(go('memoryask',{miniId:g.mini.id}))}go('minireveal',{miniId:g.mini.id});go('miniback',{miniId:g.mini.id})}`);
});
test('superfinal appears only for tied leaders, 30 seconds, nearest ties and repeat with eligible-only input',()=>{
 const {run,nodes}=setup();
 run(`let superClock=1000000;Date.now=()=>superClock;add('Анна');add('Борис');add('Вера');go('start');go('adjust',{playerId:g.players[0].id,delta:200});go('adjust',{playerId:g.players[1].id,delta:200});go('finish');assert(app.innerHTML.includes('Суперфинал'));timed=false;
 assert(go('starttiebreak'));go('minireveal',{miniId:g.mini.id});assert(g.players[0].score===200&&g.players[1].score===200);go('miniback',{miniId:g.mini.id});assert(g.phase==='finished'&&app.innerHTML.includes('Суперфинал'));
 assert(go('starttiebreak'));assert(g.phase==='mini'&&g.mini.deadline===superClock+30000&&g.mini.eligibleIds.length===2);assert(viewGame(g,host).mini.totalPlayers===2);assert(!viewGame(g,host).mini.target);assert(!app.innerHTML.includes('>Вера</option>'));
 const target=miniQuestion(g.mini).target;assert(!go('minihostguess',{miniId:g.mini.id,playerId:g.players[2].id,value:target}))`);
 nodes['#mini-player'].value=run('g.players[0].id');nodes['#mini-value'].value=String(run('target-1'));
 run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}))`);
 nodes['#mini-player'].value=run('g.players[1].id');nodes['#mini-value'].value=String(run('target+1'));
 run(`assert(submitMiniForm({dataset:{mini:g.mini.id}}));go('minireveal',{miniId:g.mini.id});assert(g.players[0].score===300&&g.players[1].score===300&&g.players[2].score===0);assert(app.innerHTML.includes('+100'));assert(app.innerHTML.includes('Вернуться к итогам'));go('miniback',{miniId:g.mini.id});assert(g.phase==='finished'&&app.innerHTML.includes('Суперфинал'));
 assert(go('starttiebreak'));const target2=miniQuestion(g.mini).target;assert(go('minihostguess',{miniId:g.mini.id,playerId:g.players[0].id,value:target2}));assert(go('minihostguess',{miniId:g.mini.id,playerId:g.players[1].id,value:target2+10}));go('minireveal',{miniId:g.mini.id});go('miniback',{miniId:g.mini.id});assert(g.phase==='finished'&&g.players[0].score===400&&g.players[1].score===300);assert(!app.innerHTML.includes('data-action="starttiebreak"'));assert(!go('starttiebreak'))`);
});
test('superfinal save migrates old backups, preserves eligible players, fixed timer, results and return to final',()=>{
 const {run,storage}=setup();
 run(`let tf=1000000;Date.now=()=>tf;add('Анна');add('Борис');add('Вера');go('start');go('adjust',{playerId:g.players[0].id,delta:100});go('adjust',{playerId:g.players[1].id,delta:100});go('finish');const old=JSON.parse(JSON.stringify(makeSnapshot()));delete old.game.tiebreakUsed;assert(parseSnapshot(JSON.stringify(old)).g.tiebreakUsed.length===0);timed=false;go('starttiebreak');
 const target=miniQuestion(g.mini).target;go('minihostguess',{miniId:g.mini.id,playerId:g.players[0].id,value:target});tf+=9000;persist();const broken=JSON.parse(JSON.stringify(makeSnapshot()));broken.game.mini.eligibleIds.push(g.players[2].id);assert.throws(()=>parseSnapshot(JSON.stringify(broken)))`);
 const next=setup(storage);
 next.run(`assert(g.mini.kind==='tiebreak'&&g.pausedRemainingMs===21000&&g.mini.eligibleIds.length===2&&g.mini.guesses.length===1);assert(!app.innerHTML.includes('id="mini-entry"'));go('resume',{miniId:g.mini.id});assert(g.deadline!==Number.MAX_SAFE_INTEGER);go('minireveal',{miniId:g.mini.id});assert(g.players[0].score===200&&g.players[1].score===100);persist()`);
 const resolved=setup(storage);
 resolved.run(`assert(g.mini.revealed&&g.players[0].score===200);assert(!go('minireveal',{miniId:g.mini.id}));go('miniback',{miniId:g.mini.id});assert(g.phase==='finished'&&g.players[0].score===200);assert(!app.innerHTML.includes('data-action="starttiebreak"'))`);
});
test('late player joins at board only, starts with zero and keeps current game intact',()=>{
 const {run,storage}=setup();
 run(`add('Анна');add('Борис');go('start');assert(app.innerHTML.includes('Управление участниками'));assert(app.innerHTML.includes('id="join"'));const q=viewGame(g,host).board[0].questions[0];go('select',{questionId:q.id});assert(!app.innerHTML.includes('id="join"'));assert(!add('Поздний'));go('open');go('hostbuzz',{playerId:g.players[0].id});go('correct');go('back');
 assert(g.players[0].score===100&&g.used.length===1);assert(add('Вера'));assert(!add('  вера  '));assert(g.players.length===3&&g.players[2].score===0&&g.players[0].score===100&&g.used.includes(q.id));persist()`);
 const next=setup(storage);
 next.run(`assert(g.phase==='board'&&g.players.length===3&&g.players[0].score===100&&g.players[2].name==='Вера'&&g.used.length===1);go('finish');assert(!app.innerHTML.includes('id="join"'));assert(!add('Поздний'))`);
});
test('rename form validates duplicate and retains identity, score, stats and stored result across all allowed stages',()=>{
 const {run,nodes,storage}=setup();
 run(`add('Анна');add('Борис');assert(app.innerHTML.includes('Переименовать участника'))`);
 nodes['#rename-player'].value=run('g.players[0].id');nodes['#rename-name'].value=' борис ';
 run(`assert(!submitRenameForm());assert(g.players[0].name==='Анна')`);
 nodes['#rename-name'].value='Аня';
 run(`assert(submitRenameForm());const origId=g.players[0].id,origToken=g.players[0].token;assert(g.players[0].name==='Аня');go('start');const q=viewGame(g,host).board[0].questions[0];go('select',{questionId:q.id});assert(!app.innerHTML.includes('id="rename-form"'));assert(!go('renameplayer',{playerId:origId,name:'Не сейчас'}));go('open');go('hostbuzz',{playerId:origId});go('correct');go('back');assert(g.players[0].score===100&&g.players[0].correct===1)`);
 nodes['#rename-player'].value=run('origId');nodes['#rename-name'].value='Аннушка';
 run(`assert(submitRenameForm());assert(g.players[0].id===origId&&g.players[0].token===origToken&&g.players[0].score===100&&g.players[0].correct===1);go('finish');assert(app.innerHTML.includes('Аннушка'));assert(app.innerHTML.includes('Переименовать участника'))`);
 nodes['#rename-name'].value='Анна финал';
 run(`assert(submitRenameForm());assert(resultsCsv(g.players).includes('Анна финал'));assert(g.players[0].id===origId);persist()`);
 const next=setup(storage);
 next.run(`assert(g.phase==='finished'&&g.players[0].name==='Анна финал'&&g.players[0].score===100&&g.players[0].correct===1&&g.players[0].id==='p1');assert(app.innerHTML.includes('Анна финал'))`);
});
test('rose theme applies immediately, persists through reload and round transitions, defaults old reserves to forest',()=>{
 const first=setup();
 assert.equal(first.themeAttrs['data-theme'],'forest');
 first.run(`assert(app.innerHTML.includes('Розовый бархат'));assert(g.settings.theme==='forest');add('Анна');const before=JSON.parse(JSON.stringify(makeSnapshot()));delete before.game.settings.theme;assert(parseSnapshot(JSON.stringify(before)).g.settings.theme==='forest');
 assert(go('settings',{theme:'rose'}));assert(g.settings.theme==='rose');assert(!go('settings',{theme:'wrong'}));assert(g.settings.theme==='rose');assert(app.innerHTML.includes('value="rose" selected'));go('start');const q=viewGame(g,host).board[0].questions[0];go('select',{questionId:q.id});go('reveal');go('back');go('finish');assert(g.settings.theme==='rose');persist()`);
 assert.equal(first.themeAttrs['data-theme'],'rose');
 const second=setup(first.storage);
 assert.equal(second.themeAttrs['data-theme'],'rose');
 second.run(`assert(g.phase==='finished'&&g.settings.theme==='rose');go('continuepack',{packId:PACKS[1].id});assert(g.settings.theme==='rose');go('settings',{theme:'forest'});assert(g.settings.theme==='forest');const invalid=JSON.parse(JSON.stringify(makeSnapshot()));invalid.game.settings.theme='script';assert.throws(()=>parseSnapshot(JSON.stringify(invalid)))`);
 assert.equal(second.themeAttrs['data-theme'],'forest');
 assert.match(html,/:root\[data-theme="rose"\]/);
});
test('memory snapshots preserve stages, fixed pause time, and earned points without double-award',()=>{
 const {run}=setup();
 run(`let fakeNow=2000000;Date.now=()=>fakeNow;add('Анна');add('Борис');go('start');timed=false;go('startmemory');assert(g.mini.memoryPhase==='memorize');assert(g.mini.deadline-fakeNow===12000);fakeNow+=5000;
 let snapshot=JSON.stringify(makeSnapshot(fakeNow));let migrated=parseSnapshot(snapshot,fakeNow+30000);assert(migrated.g.mini.memoryPhase==='memorize');assert(migrated.g.pausedRemainingMs===7000);assert(migrated.g.deadline===null);assert(migrated.g.memoryUsed.length===1);adoptSnapshot(migrated);fakeNow+=30000;go('resume',{miniId:g.mini.id});assert(g.mini.deadline-fakeNow===7000);fakeNow+=7000;go('memoryask',{miniId:g.mini.id});assert(g.mini.memoryPhase==='answer');assert(g.mini.deadline-fakeNow===20000);
 const q=miniQuestion(g.mini);go('minihostguess',{miniId:g.mini.id,playerId:g.players[0].id,value:q.answerIndex});go('minireveal',{miniId:g.mini.id});assert(g.players[0].score===200);snapshot=JSON.stringify(makeSnapshot(fakeNow));migrated=parseSnapshot(snapshot,fakeNow+30000);assert(migrated.g.players[0].score===200);assert(migrated.g.mini.results[0].won);assert(migrated.g.mini.memoryPhase==='answer');
 const bad=JSON.parse(snapshot);bad.game.mini.memoryPhase='memorize';assert.throws(()=>parseSnapshot(JSON.stringify(bad)));`);
});
test('older offline snapshot without memory history migrates safely',()=>{
 const {run}=setup();run(`add('Анна');go('start');let old=makeSnapshot();delete old.game.memoryUsed;let restored=parseSnapshot(JSON.stringify(old));assert(Array.isArray(restored.g.memoryUsed));assert(restored.g.memoryUsed.length===0);`);
});
test('expanded Mix keeps old cursor 3 and restores cursor 4 for the new memory round',()=>{
 const {run}=setup();run(`add('Анна');add('Борис');go('start');let old=makeSnapshot();old.game.mixCursor=3;delete old.game.memoryUsed;let legacy=parseSnapshot(JSON.stringify(old));assert(legacy.g.mixCursor===3);adoptSnapshot(legacy);
 let mixTime=1000000;Date.now=()=>mixTime;const normal=()=>{go('nextmixed',{seed:0});go('reveal');go('back')};normal();normal();normal();assert(viewGame(g,host).mixed.nextBonusKind==='charades');go('nextmixed',{seed:0});assert(g.mini.kind==='charades'&&g.mixCursor===4);go('minireveal',{miniId:g.mini.id});go('miniback',{miniId:g.mini.id});let saved=parseSnapshot(JSON.stringify(makeSnapshot(mixTime)));assert(saved.g.mixCursor===4);adoptSnapshot(saved);normal();normal();normal();assert(viewGame(g,host).mixed.nextBonusKind==='memory');go('nextmixed',{seed:0});assert(g.mini.memoryPhase==='memorize'&&g.mixCursor===0);`);
});
test('offline toast intermission survives snapshot and resumes the same board without changing score, used cell or rotation',()=>{
 const {run}=setup();
 run(`add('Анна');add('Борис');go('start');go('select',{questionId:viewGame(g,host).board[0].questions[0].id});go('open');go('hostbuzz',{playerId:g.players[0].id});go('judge');go('correct');go('back');const before=JSON.stringify({players:g.players,used:g.used,mix:g.mixCursor,bonus:g.lastBonusAt,round:g.round});
 assert(go('startintermission'));assert(g.phase==='intermission');const first=viewGame(g,host).intermission.prompt;assert(go('nexttoast'));const second=viewGame(g,host).intermission.prompt;assert(first!==second);const snapshot=JSON.stringify(makeSnapshot());const restored=parseSnapshot(snapshot);assert(restored.g.phase==='intermission');adoptSnapshot(restored);assert(viewGame(g,host).intermission.prompt===second);assert(g.deadline===null);assert(go('endintermission'));assert(g.phase==='board');assert(JSON.stringify({players:g.players,used:g.used,mix:g.mixCursor,bonus:g.lastBonusAt,round:g.round})===before);
 const old=makeSnapshot();delete old.game.toastIndex;assert(parseSnapshot(JSON.stringify(old)).g.toastIndex===0);const bad=JSON.parse(snapshot);bad.game.toastIndex=12;assert.throws(()=>parseSnapshot(JSON.stringify(bad)));`);
});
