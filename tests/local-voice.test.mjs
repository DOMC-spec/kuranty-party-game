import test from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import {createVoiceService} from '../companion/voice.mjs';
function wave(){const b=Buffer.alloc(64);b.write('RIFF',0);b.writeUInt32LE(56,4);b.write('WAVE',8);return b}
const available=[
 {id:'winrt:irina',name:'Microsoft Irina',lang:'ru-RU',gender:'female',provider:'winrt',quality:'standard'},
 {id:'winrt:pavel',name:'Microsoft Pavel',lang:'ru-RU',gender:'male',provider:'winrt',quality:'standard'},
 {id:'sapi:zira',name:'Microsoft Zira',lang:'en-US',gender:'female',provider:'sapi',quality:'standard'}
];
function mock({hang=false,voices=available}={}){
 const calls=[];let kills=0;
 const spawn=(command,args,options)=>{const p=new EventEmitter();p.stdout=new PassThrough();p.stderr=new PassThrough();p.stdin=new PassThrough();p.kill=()=>{kills++};let input='';p.stdin.on('data',x=>input+=x.toString());p.stdin.on('finish',()=>{calls.push({command,args,options,input});const r=JSON.parse(input);if(hang)return;p.stdout.end(r.action==='list'?JSON.stringify(voices):wave().toString('base64'));p.stderr.end();p.emit('close',0)});return p};
 return {spawn,calls,get kills(){return kills}};
}
test('Prefer actual installed Russian male voice; pass phrase in stdin, never shell arguments',async()=>{const m=mock(),service=createVoiceService({spawn:m.spawn,platform:'win32',env:{}});
 assert.deepEqual((await service.listVoices()).map(v=>v.id),['winrt:pavel','winrt:irina']);
 const phrase="Привет; & echo nope '";
 assert.deepEqual(await service.synthesize({text:phrase}),wave());
 const call=m.calls.at(-1);assert.equal(call.options.shell,false);assert.equal(call.options.windowsHide,true);assert.ok(!call.args.some(x=>x.includes(phrase)));assert.equal(JSON.parse(call.input).text,phrase);assert.equal(JSON.parse(call.input).voiceId,'winrt:pavel');
 await assert.rejects(service.synthesize({text:'тест',voiceId:'fake'}),/голос не найден/);await assert.rejects(service.synthesize({text:'x'.repeat(351)}),/350/);
});
test('Prefer verified available male neural metadata, then configured male Piper before standard male',async()=>{const m=mock({voices:[...available,{id:'winrt:n',name:'Natural',provider:'winrt',quality:'neural',gender:'male',lang:'ru-RU'}]});const service=createVoiceService({spawn:m.spawn,platform:'win32',env:{KURANTY_PIPER_EXECUTABLE:'/piper.exe',KURANTY_PIPER_MODEL:'/dmitri.onnx',KURANTY_PIPER_GENDER:'male'},canAccess:async()=>{}});
 assert.deepEqual((await service.listVoices()).map(v=>v.id),['winrt:n','piper:configured','winrt:pavel','winrt:irina']);
});
test('Abort terminates child; timeout terminates stalled voice enumeration, no phantom voices',async()=>{const m=mock({hang:true}),service=createVoiceService({spawn:m.spawn,platform:'win32',timeout:20,env:{}});const controller=new AbortController();
 const pending=service.listVoices({signal:controller.signal});controller.abort();await assert.rejects(pending,{name:'AbortError'});assert.equal(m.kills,1);
 assert.deepEqual(await service.listVoices(),[]);assert.equal(m.kills,2);
});
test('No Windows or installed Piper yields an honest unsupported result; browser fallback is caller choice',async()=>{const service=createVoiceService({platform:'linux',env:{}});assert.deepEqual(await service.listVoices(),[]);await assert.rejects(service.synthesize({text:'Привет'}),/голос не найден/)});
