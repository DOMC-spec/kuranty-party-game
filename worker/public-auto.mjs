import {publicAutoEngine} from './public-auto-engine.mjs';
import {qrSvg} from './qr.mjs';
// Everything is scoped because the hosting build concatenates Worker modules.
export const publicAutoApi=(()=>{
 const {AutoError,newAutoGame,joinAutoGame,startAutoGame,advanceAutoGame,applyAutoAction,leaveAutoGame,viewAutoGame,pauseAutoGame,resumeAutoGame,finishAutoReading,nextAutoPackId}=publicAutoEngine;
 const TTL=7*86400000, CODE=/^[A-HJ-NP-Z2-9]{6}$/,TOKEN=/^[a-f0-9]{64}$/,MAX_ROOMS=2000;
 const baseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8'}});
 const err=(status,message)=>{throw new AutoError(status,message)};
 const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
 const secret=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
 const hash=async t=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t))));
 const safeEqual=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
 const codeOf=v=>{if(typeof v!=='string'||!CODE.test(v.trim().toUpperCase()))err(400,'Введите шестизначный код комнаты.');return v.trim().toUpperCase()};
 const tokenOf=req=>{const t=req.headers.get('authorization')??'';return /^Bearer [a-f0-9]{64}$/.test(t)?t.slice(7):''};
 const isHost=async(row,token)=>TOKEN.test(token)&&safeEqual(await hash(token),row.host_hash);
 const requireHost=async(row,token)=>{if(!await isHost(row,token))err(403,'Это действие доступно только создателю комнаты.');};
 const validRounds=r=>{if(r!==undefined&&![5,10,15,25].includes(r))err(400,'Выберите 5, 10, 15 или 25 вопросов.');return r??15};
 async function bodyOf(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')??''))err(415,'Требуется JSON.');
  if(Number(req.headers.get('content-length'))>8192)err(413,'Запрос слишком большой.');
  const reader=req.body?.getReader();if(!reader)err(400,'Нет параметров запроса.');
  let size=0,text='';const decoder=new TextDecoder('utf-8',{fatal:true});
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192)err(413,'Запрос слишком большой.');text+=decoder.decode(value,{stream:true})}text+=decoder.decode()}
  catch(e){try{await reader.cancel()}catch{}if(e instanceof AutoError)throw e;err(400,'Некорректный запрос.')}
  finally{reader.releaseLock()}
  let b;try{b=JSON.parse(text)}catch{err(400,'Некорректный JSON.')}if(!b||typeof b!=='object'||Array.isArray(b))err(400,'Нет параметров запроса.');return b;
 }
 async function load(db,code,now){
  const row=await db.prepare('SELECT code,rev,host_hash,state,updated_at FROM auto_rooms WHERE code=?').bind(code).first();
  if(!row||row.updated_at<now-TTL)err(404,'Комната не найдена или её срок истёк.');
  return {...row,rev:Number(row.rev),state:JSON.parse(row.state)};
 }
 async function commit(db,row,now){
  const q=await db.prepare('UPDATE auto_rooms SET state=?,rev=rev+1,updated_at=? WHERE code=? AND rev=?').bind(JSON.stringify(row.state),now,row.code,row.rev).run();
  if(q.meta?.changes===1){row.rev++;row.updated_at=now;return true}return false;
 }
 async function mutate(db,code,now,change){
  for(let i=0;i<24;i++){
   const row=await load(db,code,now),original=row.state.revision;
   let returned,failed=null;advanceAutoGame(row.state,now);
   // Save deadline transitions even when a stale/invalid action is rejected.
   try{returned=await change(row)}catch(e){if(!(e instanceof AutoError))throw e;failed=e}
   if(row.state.revision===original||await commit(db,row,now)){if(failed)throw failed;return {row,returned}}
   if(i<23)await new Promise(r=>setTimeout(r,2+Math.floor(Math.random()*7)));
  }err(409,'Комната занята. Повторите запрос.');
 }
 function breakdown(g){
  const votes=g.phase==='category'||g.phase==='roulette'?g.votes:g.phase==='miniVote'?g.miniVotes??[]:[];
  const grouped=new Map();for(const v of votes){const names=grouped.get(v.value)??[];const p=g.players.find(x=>x.id===v.playerId);if(p)names.push(p.name);grouped.set(v.value,names)}
  return [...grouped].map(([id,names])=>({id,count:names.length,names}));
 }
 async function view(row,token,origin,now){
  const host=await isHost(row,token);return {...viewAutoGame(row.state,host?'':token,now),isHost:host,joinUrl:origin+'/auto/play?code='+encodeURIComponent(row.code),...(host?{voteBreakdown:breakdown(row.state)}:{})};
 }
 async function create(db,rounds,origin,now,packId){
  // Expiry is enforced on reads; prune expired automatic rooms only, not classic rooms.
  await db.prepare('DELETE FROM auto_rooms WHERE updated_at < ?').bind(now-TTL).run();
  const total=await db.prepare('SELECT count(*) AS count FROM auto_rooms WHERE updated_at >= ?').bind(now-TTL).first();
  if(Number(total?.count)>=MAX_ROOMS)err(503,'Сейчас слишком много комнат. Попробуйте позже.');
  const hostToken=secret(),host_hash=await hash(hostToken);
  for(let i=0;i<10;i++){
   const state=newAutoGame(now,{rounds,packId,randomPack:packId===undefined}),row={code:state.code,rev:0,host_hash,state,updated_at:now};
   const result=await db.prepare('INSERT OR IGNORE INTO auto_rooms(code,rev,host_hash,state,updated_at) VALUES (?,0,?,?,?)').bind(row.code,host_hash,JSON.stringify(state),now).run();
   if(result.meta?.changes===1)return json({code:row.code,hostToken,state:await view(row,hostToken,origin,now)},201);
  }err(503,'Не удалось создать комнату. Попробуйте ещё раз.');
 }
 return async function handlePublicAuto(req,env,now=Date.now()){
  try{
   const url=new URL(req.url),path=url.pathname,origin=url.origin,method=req.method,db=env?.DB;
   if(!db)err(503,'Хранилище комнат недоступно.');
   const requestOrigin=req.headers.get('origin');if(requestOrigin&&requestOrigin!==origin||req.headers.get('sec-fetch-site')==='cross-site')err(403,'Запрос должен исходить из самой игры.');
   const token=tokenOf(req);
   if(method==='GET'&&path==='/auto-api/qr'){const code=codeOf(url.searchParams.get('code'));await load(db,code,now);return new Response(qrSvg(origin+'/auto/play?code='+encodeURIComponent(code)),{headers:{...baseHeaders,'Content-Type':'image/svg+xml; charset=utf-8'}})}
   if(method==='GET'&&path==='/auto-api/state'){const code=codeOf(url.searchParams.get('code'));const {row}=await mutate(db,code,now,()=>null);return json(await view(row,token,origin,now))}
   if(method!=='POST')err(405,'Метод запроса не поддерживается.');
   if(requestOrigin!==origin)err(403,'Запрос должен исходить из самой игры.');
   const b=await bodyOf(req);
   if(path==='/auto-api/create')return await create(db,validRounds(b.rounds),origin,now);
   if(!['/auto-api/start','/auto-api/reset','/auto-api/join','/auto-api/action','/auto-api/leave','/auto-api/pause','/auto-api/resume','/auto-api/readend'].includes(path))err(404,'Неизвестный адрес.');
   const code=codeOf(b.code);
   if(path==='/auto-api/reset'){const old=await load(db,code,now);await requireHost(old,token);return await create(db,validRounds(b.rounds??old.state.totalRounds),origin,now,nextAutoPackId(old.state))}
   const {row,returned}=await mutate(db,code,now,async row=>{
    if(path==='/auto-api/start'){await requireHost(row,token);if(b.phaseId!==undefined&&row.state.phaseId!==b.phaseId)err(409,'Этот этап уже закончился.');startAutoGame(row.state,now,b.rounds===undefined?undefined:validRounds(b.rounds),b.voice,b.midnightAt,b.mode);return null}
    if(path==='/auto-api/readend'){await requireHost(row,token);finishAutoReading(row.state,b.phaseId,now);return null}
    if(path==='/auto-api/pause'||path==='/auto-api/resume'){const actor={host:await isHost(row,token),token};(path==='/auto-api/pause'?pauseAutoGame:resumeAutoGame)(row.state,b.phaseId,now,actor);return null}
    if(path==='/auto-api/join')return joinAutoGame(row.state,b.name,now);
    if(await isHost(row,token))err(403,'Создатель комнаты должен войти как игрок на телефоне.');
    if(path==='/auto-api/leave'){leaveAutoGame(row.state,token,now);return null}
    applyAutoAction(row.state,b,token,now);return null;
   });
   if(path==='/auto-api/join')return json({id:returned.id,token:returned.token,state:await view(row,returned.token,origin,now)},201);
   return json(await view(row,token,origin,now));
  }catch(e){if(e instanceof AutoError)return json({error:e.message},e.status);console.error('Automatic room request failed',e?.name);return json({error:'Не удалось обработать запрос. Попробуйте ещё раз.'},500)}
 };
})();
