import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompanion,cleanEnv,cliArgs,parseOutput,buildPrompt} from '../companion/server.mjs';
test('companion safe flags, restricted credentials, strict JSON output',()=>{
 assert.deepEqual(cleanEnv({HOME:'home',PATH:'path',OPENAI_API_KEY:'secret',CODEX_HOME:'secret',OPENAI_BASE_URL:'https://evil'}),{HOME:'home',PATH:'path'});
 const args=cliArgs('gpt-6.3-astra');for(const flag of ['--json','--ephemeral','--ignore-user-config','read-only','never','shell_tool','unified_exec','forced_login_method="chatgpt"'])assert.ok(args.includes(flag));
 assert.throws(()=>cliArgs('arbitrary'));assert.throws(()=>buildPrompt('/judge',{question:'q',answer:'a',candidate:'b',command:'x'}));
 assert.equal(parseOutput('{"type":"item.completed","item":{"type":"agent_message","text":"ok"}}\n{"type":"turn.completed"}'),'ok');assert.throws(()=>parseOutput('{"type":"item.started","item":{"type":"command_execution"}}'));
});
test('HTTP session only, explicit model, limit and no public origin',async t=>{
 let count=0;const runner={model:'gpt-6.3-astra',status:async()=>'chatgpt',complete:async()=>{count++;return '{"text":"Совет","verdict":"unsure"}'}};
 const c=createCompanion({runner,port:0,maxCalls:1});const origin=await c.start();t.after(()=>c.server.close());
 const html=await (await fetch(origin+'/host')).text();const token=html.match(/name="kuranty-local-ai-session" content="([a-f0-9]{64})"/)[1];
 assert.equal((await (await fetch(origin+'/health')).json()).status,'chatgpt');
 const request=(headers,body={question:'Вопрос',answer:'Ответ',candidate:'Версия'})=>fetch(origin+'/ai/judge',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 assert.equal((await request({Origin:'https://evil.test','X-Session':token})).status,403);
 assert.equal((await request({Origin:origin})).status,403);assert.equal(count,0);
 assert.equal((await request({Origin:origin,'X-Session':token},{question:'x'})).status,400);
 const r=await request({Origin:origin,'X-Session':token});assert.equal(r.status,200);assert.equal((await r.json()).verdict,'unsure');assert.equal(count,1);
 assert.equal((await request({Origin:origin,'X-Session':token})).status,429);
});
test('proxy forwards only game bearer to fixed upstream; host-only injection and voice session',async t=>{
 let request=null;const c=createCompanion({port:0,runner:{model:'gpt-6.3-astra',status:async()=>'chatgpt'},upstreamFetch:async(url,options)=>{request={url,options};return new Response('{"ok":true}',{headers:{'Content-Type':'application/json'}})},voice:{listVoices:async()=>[{id:'test'}],synthesize:async()=>Buffer.from('RIFF')}});
 const origin=await c.start();t.after(()=>c.server.close());
 const host=await (await fetch(origin+'/host')).text();const token=host.match(/name="kuranty-local-ai-session" content="([a-f0-9]{64})"/)[1];
 const screen=await (await fetch(origin+'/screen')).text();assert.ok(!screen.includes(token));const home=await (await fetch(origin+'/')).text();assert.ok(home.includes(token));const qr=await fetch(origin+'/api/qr?code=ABCD',{headers:{Authorization:'Bearer game_token','X-Session':token,Cookie:'secret=x'}});assert.equal(qr.status,200);assert.equal(request.url,'https://kuranty-night-quiz.katgr477480.chatgpt.site/api/qr?code=ABCD');assert.deepEqual(request.options.headers,{Authorization:'Bearer game_token'});
 assert.equal((await fetch(origin+'/api/evil')).status,403);
 assert.equal((await fetch(origin+'/ai/voices')).status,403);assert.deepEqual(await (await fetch(origin+'/ai/voices',{headers:{'X-Session':token}})).json(),{voices:[{id:'test'}]});
 const wav=await fetch(origin+'/ai/speak',{method:'POST',headers:{Origin:origin,'X-Session':token,'Content-Type':'application/json'},body:JSON.stringify({voiceId:'test',text:'Привет'})});assert.equal(wav.headers.get('content-type'),'audio/wav');assert.equal(await wav.text(),'RIFF');
});
test('host freeform ask uses bounded input; recoverable error still requires successful completion',()=>{
 const prompt=buildPrompt('/host',{kind:'ask',context:'Как разогреть компанию?'});
 assert.match(prompt,/скрытые игровые ответы/);assert.match(prompt,/Как разогреть компанию/);
 assert.throws(()=>buildPrompt('/host',{kind:'ask',context:'x'.repeat(501)}));
 const recoverable='{"type":"error","message":"retry"}\n{"type":"item.completed","item":{"type":"agent_message","text":"ok"}}\n{"type":"turn.completed"}';
 assert.equal(parseOutput(recoverable),'ok');assert.throws(()=>parseOutput(recoverable+'\n{"type":"turn.failed"}'));assert.throws(()=>parseOutput('{"type":"error","message":"failed"}'));
});
test('local fallback creates isolated persistent room with same Worker, no upstream fetch',async t=>{
 const {mkdtemp,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const folder=await mkdtemp(join(tmpdir(),'kuranty-test-'));
 const file=join(folder,'rooms.sqlite');let sent=0;
 const options={port:0,gameMode:'local',localFile:file,runner:{model:'gpt-6.3-astra',status:async()=>'chatgpt'},upstreamFetch:async()=>{sent++;throw Error('unexpected')}};
 let c=createCompanion(options),origin=await c.start();t.after(async()=>{if(c.server.listening)await new Promise(resolve=>c.server.close(resolve));await rm(folder,{recursive:true,force:true});});
 const call=(route,body,token)=>fetch(origin+route,{method:body===undefined?'GET':'POST',headers:{Origin:origin,...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 assert.ok((await (await call('/')).text()).includes('window.KURANTY_GAME_LOCAL=true'));
 const packs=await (await call('/api/packs')).json();assert.ok(packs.length>0);
 const created=await (await call('/api/create',{packId:packs[0].id})).json();assert.ok(created.token&&created.code);
 assert.equal((await call('/api/join',{code:created.code,name:'Анна'})).status,201);
 const started=await call('/api/action',{code:created.code,action:'start'},created.token);assert.equal(started.status,200);assert.equal((await started.json()).phase,'board');
 await new Promise(resolve=>c.server.close(resolve));c=createCompanion(options);origin=await c.start();
 const state=await (await call('/api/state?code='+created.code,undefined,created.token)).json();assert.equal(state.phase,'board');assert.equal(state.players[0].name,'Анна');assert.equal(state.isHost,true);assert.equal((await call('/api/qr?code='+created.code)).status,404);assert.equal(sent,0);
});
test('LAN is explicitly local and rejects wildcard, loopback and public IPs',()=>{
 for(const ip of ['0.0.0.0','127.0.0.1','8.8.8.8','192.168.01.4','::'])assert.throws(()=>createCompanion({gameMode:'local',lanIP:ip}),/private IPv4/);
 assert.throws(()=>createCompanion({gameMode:'public',lanIP:'192.168.1.1'}),/private IPv4/);
});
