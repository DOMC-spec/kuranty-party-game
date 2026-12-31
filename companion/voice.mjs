import {spawn as spawnChild} from 'node:child_process';
import {access, mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {isAbsolute,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const helper=fileURLToPath(new URL('./voice-windows.ps1',import.meta.url));
const maxOutput=16*1024*1024;
const abortError=()=>Object.assign(new Error('Озвучка отменена'),{name:'AbortError'});
function run(spawn,command,args,input,{signal,timeout}) {
 return new Promise((resolve,reject)=>{
  if(signal?.aborted)return reject(abortError());
  let child;
  try {child=spawn(command,args,{shell:false,windowsHide:true,stdio:['pipe','pipe','pipe']})}
  catch(e){return reject(e)}
  let done=false,timer,bytes=0;const out=[];
  const finish=(error,killed=false)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);if(killed)try{child.kill()}catch{};error?reject(error):resolve(Buffer.concat(out))};
  const cancel=()=>finish(abortError(),true);
  timer=setTimeout(()=>finish(new Error('Время ожидания озвучки истекло'),true),timeout);
  signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted){cancel();return}
  child.stdout.on('data',data=>{bytes+=data.length;if(bytes>maxOutput)finish(new Error('Аудиофайл слишком большой'),true);else out.push(data)});
  child.stderr.resume();child.on('error',e=>finish(e));child.on('close',code=>finish(code===0?null:new Error('Локальный синтезатор недоступен')));
  child.stdin.on('error',()=>{});child.stdin.end(input,'utf8');
 });
}
const rank=v=>v.gender==='male'&&v.quality==='neural'&&v.provider!=='piper'?0:v.provider==='piper'&&v.gender==='male'?1:v.gender==='male'?2:v.quality==='neural'?3:4;
function wav(buffer){if(buffer.length<44||buffer.length>12*1024*1024||buffer.subarray(0,4).toString()!=='RIFF'||buffer.subarray(8,12).toString()!=='WAVE')throw new Error('Синтезатор не вернул WAV');return buffer}
export function createVoiceService({spawn=spawnChild,platform=process.platform,env=process.env,timeout=20000,canAccess=access}={}){
 const runPS=(request,signal)=>run(spawn,'powershell.exe',['-NoProfile','-NonInteractive','-File',helper],JSON.stringify(request),{signal,timeout});
 const piperPath=env.KURANTY_PIPER_EXECUTABLE,model=env.KURANTY_PIPER_MODEL;
 const piper=async()=>{if(!piperPath||!model||!isAbsolute(piperPath)||!isAbsolute(model)||!model.toLowerCase().endsWith('.onnx'))return null;try{await Promise.all([piperPath,model,model+'.json'].map(p=>canAccess(p)));return {id:'piper:configured',name:String(env.KURANTY_PIPER_NAME||'Русский Piper').slice(0,100),lang:'ru-RU',provider:'piper',quality:'neural',gender:env.KURANTY_PIPER_GENDER==='male'?'male':env.KURANTY_PIPER_GENDER==='female'?'female':'unknown'}}catch{return null}};
 async function listVoices({signal}={}){
  if(signal?.aborted)throw abortError();const voices=[];
  if(platform==='win32'){try{const result=JSON.parse((await runPS({action:'list'},signal)).toString('utf8').replace(/^\uFEFF/,''));for(const v of Array.isArray(result)?result:[])if(v&&typeof v.name==='string'&&typeof v.id==='string'&&/^ru(?:-|$)/i.test(v.lang)&&['winrt','sapi'].includes(v.provider)&&v.id.startsWith(v.provider+':'))voices.push({id:v.id,name:v.name,lang:v.lang,gender:['male','female'].includes(v.gender)?v.gender:'unknown',provider:v.provider,quality:v.quality==='neural'?'neural':'standard'})}catch(e){if(signal?.aborted)throw abortError()}}
  const local=await piper();if(local)voices.push(local);if(signal?.aborted)throw abortError();return voices.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name,'ru'));
 }
 async function synthesize({text,voiceId,signal}={}){
  if(typeof text!=='string'||!text.trim()||[...text].length>350||/[\u0000-\u0008\u000B-\u001F]/.test(text))throw new Error('Введите фразу длиной до 350 символов');
  if(signal?.aborted)throw abortError();
  const voices=await listVoices({signal}),voice=voiceId?voices.find(v=>v.id===voiceId):voices[0];if(!voice)throw new Error('Русский локальный голос не найден');
  if(voice.provider==='piper'){
    const dir=await mkdtemp(join(tmpdir(),'kuranty-voice-'));const path=join(dir,'speech.wav');
    try{await run(spawn,piperPath,['--model',model,'--output_file',path],text.trim()+'\n',{signal,timeout});if(signal?.aborted)throw abortError();return wav(await readFile(path))}finally{await rm(dir,{recursive:true,force:true})}
  }
  const output=await runPS({action:'say',text:text.trim(),voiceId:voice.id},signal);
  if(signal?.aborted)throw abortError();return wav(Buffer.from(output.toString('utf8').trim(),'base64'));
 }
 return {listVoices,synthesize};
}
