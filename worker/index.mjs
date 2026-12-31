import {publicAutoPage} from './public-auto-page.mjs';
import {publicAutoApi} from './public-auto.mjs';
import {helpPage} from './help.mjs';
import {midnightPage} from './midnight.mjs';
import {PACKS} from './questions.mjs';
import {page} from './page.mjs';
import {qrSvg} from './qr.mjs';
import {newGame,joinGame,applyAction,viewGame,DomainError,API_VERSION} from './engine.mjs';
const CODE=/^[A-HJ-NP-Z2-9]{6}$/;
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
const fail=(status,error)=>json({error},status);
const codeOf=s=>{const code=String(s??'').trim().toUpperCase();if(!CODE.test(code))throw new DomainError(400,'Код комнаты должен состоять из шести букв или цифр.');return code};
const tokenOf=req=>{const value=req.headers.get('authorization')??'';return value.startsWith('Bearer ')?value.slice(7):''};
const randomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>alphabet[x&31]).join('');
const randomToken=()=>crypto.randomUUID().replace(/-/g,'')+crypto.randomUUID().replace(/-/g,'');
const joinUrl=(origin,code)=>origin+'/play?code='+encodeURIComponent(code);
const publicPacks=()=>PACKS.map(({id,title,description,categories})=>({id,title,description,categories:categories.map(({id,title})=>({id,title}))}));
async function parseBody(req){
 const limit=8192;if(Number(req.headers.get('content-length'))>limit)throw new DomainError(413,'Запрос слишком большой.');
 const reader=req.body?.getReader();if(!reader)throw new DomainError(400,'Запрос не содержит параметров.');
 let size=0,text='';const decoder=new TextDecoder('utf-8',{fatal:true});
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit)throw new DomainError(413,'Запрос слишком большой.');text+=decoder.decode(value,{stream:true})}text+=decoder.decode()}
 catch(error){try{await reader.cancel()}catch{}if(error instanceof DomainError)throw error;throw new DomainError(400,'Некорректная кодировка запроса.')}
 finally{reader.releaseLock()}
 let value;try{value=JSON.parse(text)}catch{throw new DomainError(400,'Запрос должен быть в формате JSON.')}if(!value||typeof value!=='object'||Array.isArray(value))throw new DomainError(400,'Запрос не содержит параметров.');return value;
}
async function getRoom(db,code){const row=await db.prepare('SELECT code,rev,state,updated_at FROM rooms WHERE code=?').bind(code).first();if(!row||row.updated_at<Date.now()-7*86400000)throw new DomainError(404,'Комната не найдена или её срок истёк. Проверьте код.');return {code,rev:Number(row.rev),state:JSON.parse(row.state),updated_at:row.updated_at}}
async function mutate(db,code,change){for(let attempt=0;attempt<24;attempt++){const room=await getRoom(db,code);const result=change(room.state);const write=await db.prepare('UPDATE rooms SET state=?,rev=rev+1,updated_at=? WHERE code=? AND rev=?').bind(JSON.stringify(result),Date.now(),code,room.rev).run();if(write.meta?.changes===1)return {state:result,rev:room.rev+1};if(attempt<23)await new Promise(resolve=>setTimeout(resolve,2+Math.floor(Math.random()*7)))}throw new DomainError(409,'Комната сейчас обрабатывает несколько ответов. Попробуйте ещё раз.')}
async function handle(request,env){const url=new URL(request.url),path=url.pathname,method=request.method;
 if(path.startsWith('/auto-api/'))return publicAutoApi(request,env);
 if(method==='GET'&&['/auto','/auto/play'].includes(path))return new Response(publicAutoPage,{headers:{...headers,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"}});
 if(method==='GET'&&['/','/play','/host','/screen','/midnight','/help'].includes(path))return new Response(path==='/midnight'?midnightPage:path==='/help'?helpPage:page,{headers:{...headers,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' http://127.0.0.1:11434; base-uri 'none'; frame-ancestors "+(path==='/midnight'?"'self'":"'none'")}});
 if(method==='GET'&&path==='/api/packs')return json(publicPacks());
 if(method==='GET'&&path==='/api/qr'){const code=codeOf(url.searchParams.get('code'));return new Response(qrSvg(joinUrl(url.origin,code)),{headers:{...headers,'content-type':'image/svg+xml; charset=utf-8'}})}
 if(!path.startsWith('/api/'))return fail(404,'Страница не найдена.');
 const db=env?.DB;if(!db)return fail(503,'Хранилище комнат пока недоступно.');
 if(method==='GET'&&path==='/api/state'){
  const code=codeOf(url.searchParams.get('code')),row=await getRoom(db,code),raw=url.searchParams.get('since'),now=Date.now();
  const since=raw!==null&&/^\d+$/.test(raw)&&Number.isSafeInteger(Number(raw))?Number(raw):null;
  if(since!==null&&since===row.rev)return json({unchanged:true,revision:row.rev,serverTime:now,apiVersion:API_VERSION});
  return json(viewGame(row.state,tokenOf(request),now,joinUrl(url.origin,code),code,row.rev));
 }
 if(method!=='POST')return fail(405,'Метод запроса не поддерживается.');
 const origin=request.headers.get('origin');if(origin&&origin!==url.origin)return fail(403,'Запрос должен исходить из самой игры.');
 const body=await parseBody(request);
 if(path==='/api/create') {const token=randomToken(),state=newGame(body.packId||undefined,token),now=Date.now();for(let attempt=0;attempt<10;attempt++){const code=randomCode();const write=await db.prepare('INSERT OR IGNORE INTO rooms (code,rev,state,updated_at) VALUES (?,0,?,?)').bind(code,JSON.stringify(state),now).run();if(write.meta?.changes===1){return json({code,token},201)}}return fail(503,'Не получилось создать уникальную комнату. Попробуйте ещё раз.');}
 if(path==='/api/join') {const code=codeOf(body.code),token=randomToken(),playerId=crypto.randomUUID();await mutate(db,code,s=>joinGame(s,body.name,token,playerId));return json({code,token,playerId},201);}
 if(path==='/api/action'){
  const code=codeOf(body.code),token=tokenOf(request),reissue=body.action==='reissueplayer',newToken=reissue?randomToken():null;
  const action=reissue?{action:'reissueplayer',playerId:body.playerId,newToken}:body;
  const row=await mutate(db,code,s=>applyAction(s,action,token,Date.now()));const state=viewGame(row.state,token,Date.now(),joinUrl(url.origin,code),code,row.rev);
  return json(reissue?{...state,recoveryKey:code+':'+newToken}:state);
 }
 return fail(404,'Неизвестный адрес.');}
export default{async fetch(request,env){try{return await handle(request,env)}catch(error){if(error instanceof DomainError)return fail(error.status,error.message);console.error('Request error',error?.name,error?.message);return fail(500,'Не удалось обработать запрос. Попробуйте ещё раз.')}}};
