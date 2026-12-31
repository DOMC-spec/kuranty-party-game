import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {homedir} from 'node:os';
import {qrSvg} from '../worker/qr.mjs';
import {newAutoGame,startAutoGame,joinAutoGame,leaveAutoGame,applyAutoAction,advanceAutoGame,viewAutoGame,AutoError} from './auto-engine.mjs';
import {autoPage} from './auto-page.mjs';
import {createAutoNarrator,createSystemPlayer} from './auto-narrator.mjs';
import {midnightWindow,chimeWave} from './auto-midnight.mjs';
const CODE=/^[A-HJ-NP-Z2-9]{6}$/;
const tokenOf=req=>{const h=req.headers.authorization||'';return /^Bearer [a-f0-9]{64}$/.test(h)?h.slice(7):''};
const allowed=['ready','vote','answer','again','minianswer','minivote','modevote','memoflip'];
const defaultFile=()=>process.env.KURANTY_AUTO_FILE||join(process.env.LOCALAPPDATA||homedir(),'.kuranty-local','auto-party.json');
async function readJson(req){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new AutoError(415,'Нужен JSON.');let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>4096)throw new AutoError(413,'Запрос слишком большой.')}let data;try{data=JSON.parse(raw)}catch{throw new AutoError(400,'Некорректный запрос.')}if(!data||typeof data!=='object'||Array.isArray(data))throw new AutoError(400,'Некорректные данные.');return data}
export function createAutoRoutes({file=defaultFile(),voice,runner,narratorFactory=createAutoNarrator,now=()=>Date.now(),tickMs=400,playMidnight=createSystemPlayer()}={}){
 let game=null, savedRev=-1, hostLine='',lastPhaseId=-1, asks=new Set(),timer=null,askedInFlight=false,lastScreenSeen=0,midnight=null,midnightSince=0,bellsAt=null,bellController=null,screenPausedAt=null,manualPaused=false,manualPauseOwner=null,frozenAt=null,reading=null,readCompletedPhaseId=null;
 if(file!==':memory:')try{const data=JSON.parse(readFileSync(file,'utf8'));if(data?.version===1&&CODE.test(data.code)&&Array.isArray(data.players)&&Number.isInteger(data.revision)){game=data;const t=now();if(game.deadline!=null)game.deadline=t+Math.max(1000,game.deadline-(Number.isFinite(data._savedAt)?data._savedAt:t));screenPausedAt=t;frozenAt=t;manualPaused=data._manualPaused===true;manualPauseOwner=manualPaused&&data._manualPauseOwner?data._manualPauseOwner:null;if(data._reading&&data._reading.phaseId===game.phaseId&&game.phase==="question"){const budget=Math.max(5000,Math.min(45000,Number(data._reading.budget)||15000));reading={phaseId:game.phaseId,until:t+budget,budget,started:false,generation:0};game.deadline=reading.until+30000;lastPhaseId=game.phaseId;}}}catch{}
 function save(){if(!game||game.revision===savedRev)return;savedRev=game.revision;if(file!==':memory:')try{mkdirSync(dirname(file),{recursive:true,mode:0o700});writeFileSync(file+'.tmp',JSON.stringify({...game,_savedAt:frozenAt??now(),_manualPaused:manualPaused,_manualPauseOwner:manualPauseOwner,_reading:reading?{phaseId:reading.phaseId,budget:reading.budget}:null}),{mode:0o600});renameSync(file+'.tmp',file)}catch{savedRev=-1}}
 const narrator=narratorFactory({voice,runner,maxAICalls:50,aiTimeout:18000,onLine:line=>{if(frozenAt!==null||manualPaused)return;hostLine=String(typeof line==='string'?line:line?.text||'').slice(0,350)}});
 function stateFor(token='',showVotes=false){const state=viewAutoGame(game,token,frozenAt??now());if(frozenAt!==null&&state.mini?.kind==='sequence'){delete state.mini.currentSymbol;delete state.mini.step;delete state.mini.visibleUntil}if(frozenAt!==null&&state.mini?.kind==='memo'){delete state.mini.cards;delete state.mini.lockRemainingMs}const shared=showVotes&&!manualPaused&&['category','roulette','miniVote'].includes(state.phase);const breakdown=new Map();if(shared){const votes=state.phase==='miniVote'?(game.miniVotes||[]):(game.votes||[]);for(const v of votes){const p=game.players.find(x=>x.id===v.playerId);if(!p)continue;const category=state.phase==='category'?state.categories.find(c=>c.id===v.value):null;const id=category?.questions?.find(q=>!q.used)?.id||v.value;if(typeof id!=='string')continue;const names=breakdown.get(id)||[];names.push(p.name);breakdown.set(id,names)}}return {...state,...(manualPaused?{question:null,mini:null,result:null,miniResult:null,roulette:null,categories:[],miniChoices:[]}:{}),serverTime:now(),midnight:!!midnight,waitingForScreen:screenPausedAt!==null,paused:manualPaused,pausedBy:manualPaused?(manualPauseOwner?.name||"Экран компьютера"):null,canResume:manualPaused&&(showVotes||!!state.me&&state.me.id===manualPauseOwner?.id),pausedRemainingMs:manualPaused&&game.deadline!=null?Math.max(0,(reading?reading.until:game.deadline)-(frozenAt??now())):null,reading:!!reading,readingRemainingMs:reading?Math.max(0,reading.until-(frozenAt??now())):null,hostLine,...(shared?{voteBreakdown:[...breakdown].map(([id,names])=>({id,names}))}:{})}};
 function beginReading(t){const text=String(viewAutoGame(game,"",t).question?.text||"");const budget=Math.min(45000,Math.max(5000,Math.ceil(text.length/10)*1000+5000));reading={phaseId:game.phaseId,budget,until:t+budget,generation:0,started:false};game.deadline=reading.until+30000;game.revision++;save()}
 function finishReading(r,t){if(reading!==r||game.phaseId!==r.phaseId||frozenAt!==null)return;reading=null;readCompletedPhaseId=r.phaseId;game.deadline=t+30000;game.revision++;save()}
 function tick(){if(!game)return;const t=now(),show=midnightWindow(t);let changed=false;
  const screenGone=t-lastScreenSeen>15000;if(screenGone&&screenPausedAt===null){screenPausedAt=t;changed=true}else if(!screenGone&&screenPausedAt!==null){screenPausedAt=null;changed=true}
  if(show&&!midnight){midnight=show;midnightSince=t;hostLine='С Новым годом!';changed=true}else if(!show&&midnight){midnight=null;hostLine='';bellController?.abort();bellController=null;changed=true}
  const freeze=manualPaused||screenPausedAt!==null||!!midnight;if(freeze&&frozenAt===null){frozenAt=t;if(reading){reading.generation++;reading.started=false}narrator.stop();changed=true}else if(!freeze&&frozenAt!==null){const delta=Math.max(0,t-frozenAt);if(game.deadline!=null)game.deadline+=delta;if(reading){reading.until=t+reading.budget;game.deadline=reading.until+30000;}frozenAt=null;changed=true}
  if(changed){game.revision++;save()}
  if(show){if(t>=show.at&&t<show.at+5000&&bellsAt!==show.at&&t-lastScreenSeen<30000){bellsAt=show.at;bellController=new AbortController();void Promise.resolve(playMidnight(chimeWave(),{signal:bellController.signal})).catch(()=>{})}return;}
  if(freeze)return;if(reading&&reading.phaseId===game.phaseId&&t>=reading.until){const r=reading;r.generation++;narrator.stop();finishReading(r,t)}advanceAutoGame(game,t);if(game.phaseId!==lastPhaseId){const wasKnown=lastPhaseId!==-1;lastPhaseId=game.phaseId;hostLine='';asks=new Set();reading=null;readCompletedPhaseId=null;if(wasKnown&&game.phase==='question')beginReading(t);}save();if(t-lastScreenSeen<30000){if(reading){const r=reading;if(!r.started){r.started=true;const generation=r.generation;try{const spoken=narrator.onState(viewAutoGame(game,'',t));if(!spoken||typeof spoken.then!=='function')finishReading(r,t);else Promise.resolve(spoken).then(()=>{if(r.generation===generation)finishReading(r,now())},()=>{if(r.generation===generation)finishReading(r,now())})}catch{finishReading(r,t)}}}else if(!(game.phase==='question'&&readCompletedPhaseId===game.phaseId))narrator.onState(viewAutoGame(game,'',t));}else{narrator.stop()}}

 function start(){if(timer)return;timer=setInterval(()=>{try{tick()}catch{}},tickMs);timer.unref?.()}
 function stop(){if(timer)clearInterval(timer);timer=null;narrator.stop();bellController?.abort();save()}
 async function handle(req,res,{origin,isGuest=false,lanOrigin='',validToken=()=>false,session=''}={}){
  const url=new URL(req.url,origin),path=url.pathname;
  if(!['/auto','/auto/play'].includes(path)&&!path.startsWith('/auto-api/'))return false;
  const send=(status,body,type='application/json; charset=utf-8')=>{if(res.destroyed)return true;res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; media-src 'self' blob: data:; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'",'X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(type.startsWith('application/json')?JSON.stringify(body):body);return true};
  try{
   if(req.method==='GET'&&(path==='/auto'||path==='/auto/play')){
    const screen=path==='/auto';if(screen&&isGuest)return send(403,{error:'Только экран компьютера.'});
    const config='<script>window.KURANTY_AUTO_SESSION='+JSON.stringify(screen?session:'')+';window.KURANTY_AUTO_LAN_ORIGIN='+JSON.stringify(lanOrigin)+';window.KURANTY_AUTO_GUEST_ORIGIN='+JSON.stringify(lanOrigin)+';window.KURANTY_AUTO_SCREEN='+JSON.stringify(screen)+';</script>';
    return send(200,autoPage.replace('</head>',config+'</head>'),'text/html; charset=utf-8');
   }
   if(req.method==='POST'&&req.headers.origin!==origin)return send(403,{error:'Запрос не с экрана игры.'});
   if(req.method==='POST'&&path==='/auto-api/create'){
    if(isGuest||!validToken(req.headers['x-session']))return send(403,{error:'Только экран компьютера.'});
    lastScreenSeen=now();if(!game)game=newAutoGame(now());tick();start();return send(200,{...stateFor(),joinUrl:lanOrigin?lanOrigin+'/auto/play?code='+game.code:''});
   }
   if(!game)return send(404,{error:'Сначала откройте автоигру на компьютере.'});
   tick();
   if(req.method==='POST'&&path==='/auto-api/pause'){
    const isHost=!isGuest&&validToken(req.headers['x-session']);const token=tokenOf(req);const me=isHost?null:stateFor(token).me;if(!isHost&&(!me||me.active===false))return send(403,{error:'Сначала присоединитесь к игре.'});const b=await readJson(req);if(b.code!==game.code||b.phaseId!==game.phaseId||typeof b.paused!=='boolean'||['lobby','finished'].includes(game.phase))return send(409,{error:'Этап изменился. Обновите игру.'});if(midnight)return send(409,{error:'Сейчас новогоднее шоу.'});if(manualPaused&&!b.paused&&!isHost&&manualPauseOwner?.id!==me.id)return send(403,{error:'Продолжить может тот, кто поставил паузу, или экран компьютера.'});if(isHost)lastScreenSeen=now();if(manualPaused!==b.paused){manualPaused=b.paused;manualPauseOwner=manualPaused?(isHost?{id:'host',name:'Экран компьютера'}:{id:me.id,name:me.name}):null;game.revision++;hostLine='';narrator.stop();}tick();save();return send(200,stateFor(token,isHost));
   }
   if(req.method==='POST'&&manualPaused&&path!=='/auto-api/reset')return send(409,{error:'Игра на паузе. Дождитесь продолжения.'});
   if(req.method==='POST'&&screenPausedAt!==null&&isGuest)return send(409,{error:'Общий экран отключён. Игра продолжится, когда экран вернётся.'});
   if(req.method==='POST'&&midnight)return send(409,{error:'Сейчас новогоднее шоу. Игра продолжится автоматически.'});
   if(req.method==='POST'&&path==='/auto-api/reset'){
    if(isGuest||!validToken(req.headers['x-session']))return send(403,{error:'Только экран компьютера.'});
    const b=await readJson(req);if(b.code!==game.code||b.confirm!==true)return send(409,{error:'Подтвердите начало новой партии.'});
    if(file!==':memory:'){try{mkdirSync(dirname(file),{recursive:true,mode:0o700});writeFileSync(file+'.previous',JSON.stringify(game),{mode:0o600})}catch{return send(503,{error:'Не удалось сохранить предыдущую игру.'})}}
    narrator.stop();game=newAutoGame(now(),{previous:game});midnight=null;screenPausedAt=null;manualPaused=false;manualPauseOwner=null;frozenAt=null;reading=null;readCompletedPhaseId=null;lastScreenSeen=now();lastPhaseId=-1;savedRev=-1;hostLine='';asks=new Set();tick();return send(200,{...stateFor(),joinUrl:lanOrigin?lanOrigin+'/auto/play?code='+game.code:''});
   }
   if(req.method==='POST'&&path==='/auto-api/start'){
    if(isGuest||!validToken(req.headers['x-session']))return send(403,{error:'Только экран компьютера.'});
    const b=await readJson(req);if(b.code!==game.code||b.phaseId!==game.phaseId)return send(409,{error:'Лобби изменилось. Обновите страницу.'});
    lastScreenSeen=now();startAutoGame(game,now(),b.rounds,b.mode);tick();return send(200,stateFor());
   }
   if(req.method==='GET'&&path==='/auto-api/state'){
    if(url.searchParams.get('code')!==game.code)return send(404,{error:'Неверный код комнаты.'});
    const authorisedScreen=!isGuest&&validToken(req.headers['x-session']);if(authorisedScreen){lastScreenSeen=now();tick()}
    return send(200,{...stateFor(tokenOf(req),authorisedScreen),joinUrl:lanOrigin?lanOrigin+'/auto/play?code='+game.code:''});
   }
   if(req.method==='GET'&&path==='/auto-api/qr'){
    if(url.searchParams.get('code')!==game.code||!lanOrigin)return send(404,{error:'Нет сети для подключения телефонов.'});return send(200,qrSvg(lanOrigin+'/auto/play?code='+game.code),'image/svg+xml');
   }
   if(req.method!=='POST')return send(404,{error:'Неизвестный адрес.'});
   const b=await readJson(req);if(b.code!==game.code)return send(404,{error:'Неверный код комнаты.'});
   if(path==='/auto-api/join'){const p=joinAutoGame(game,b.name,now());tick();return send(201,{...p,code:game.code,state:stateFor(p.token)});}
   const action=path.slice('/auto-api/'.length),token=tokenOf(req);if(action==='answer'&&reading)return send(409,{error:'Ведущий читает вопрос. Ответы откроются после чтения.'});
   if(action==='leave'){leaveAutoGame(game,token,now());tick();return send(200,{ok:true});}
   if(action==='ask'){
    const state=stateFor(token);if(!state.me)return send(403,{error:'Сначала присоединитесь к игре.'});
    if(!['lobby','category','miniVote','reveal','miniReveal','finished'].includes(state.phase)||b.phaseId!==state.phaseId)return send(409,{error:'Вопросы ведущему доступны в перерыве, после ответа.'});
    const text=typeof b.text==='string'?b.text.trim():'';if(!text||text.length>200||/[\x00-\x1f]/.test(text))return send(400,{error:'Введите короткий вопрос (до 200 символов).'});
    if(asks.has(state.me.id)||askedInFlight)return send(429,{error:'Ведущий занят или уже ответил вам на этом этапе.'});asks.add(state.me.id);askedInFlight=true;
    try{const answer=await narrator.askGuest(stateFor(),{playerName:state.me.name,text});if(answer?.status==='busy'||answer?.status==='unavailable')asks.delete(state.me.id);return send(200,typeof answer==='string'?{text:answer,status:'ok'}:answer)}catch{return send(503,{error:'Ведущий сейчас недоступен. Игра продолжится.'})}finally{askedInFlight=false}
   }
   if(!allowed.includes(action))return send(404,{error:'Неизвестное действие.'});
   applyAutoAction(game,{action,phaseId:b.phaseId,value:b.value},token,now());tick();return send(200,stateFor(token));
  }catch(e){return send(e instanceof AutoError?e.status:500,{error:e instanceof AutoError?e.message:'Действие не удалось. Попробуйте ещё раз.'})}
 }
 return {handle,start,stop};
}
