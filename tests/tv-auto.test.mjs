import test from 'node:test';
import assert from 'node:assert/strict';
import {tvMidnightWindow,makeTvAuto,tvAutoMarkup} from '../worker/tv-auto.mjs';
import {page} from '../worker/page.mjs';
import worker from '../worker/index.mjs';
test('TV trigger spans exactly the last 10 seconds and the live 45-second show',()=>{
 const t=new Date(2027,0,1).getTime();assert.equal(tvMidnightWindow(t-10001),false);assert.equal(tvMidnightWindow(t-10000),true);assert.equal(tvMidnightWindow(t),true);assert.equal(tvMidnightWindow(t+44999),true);assert.equal(tvMidnightWindow(t+45000),false);assert.equal(tvMidnightWindow(t+3600000),false);
});
function controller(){
 const nodes=new Map(),events={},messages=[],count={focus:0};let id='tvAutoButton';
 const node=(name)=>{if(!nodes.has(name))nodes.set(name,{hidden:name==='tvAutoOverlay',dataset:{},attrs:{},inert:false,setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k];if(k==='src')this.src=''},addEventListener(k,f){events[name+':'+k]=f},focus(){count.focus++}});return nodes.get(name)};
 node('tvAutoFrame').contentWindow={postMessage:(message,target)=>messages.push({message,target})};
 const document={getElementById:node,querySelector:()=>node('shell'),documentElement:{classList:{toggle(){}}},get activeElement(){return node(id)},addEventListener(k,f){events[k]=f}};
 const window={addEventListener(k,f){events[k]=f}};const origin='https://game.example';
 const api=makeTvAuto(document,window,tvMidnightWindow,origin);
 return {api,node,events,messages,origin,count};
}
test('TV can opt in, keep iframe and audio setup mounted, trigger rehearsal, then return without changing room',()=>{
 const {api,node,events,messages,origin}=controller(),frame=node('tvAutoFrame');
 api.setScreen('host','ABCDEF','rose');assert.equal(api.open(),false);
 api.setScreen('screen','ABCDEF','rose');assert.equal(api.open(),true);assert.equal(node('tvAutoOverlay').hidden,false);assert.equal(node('shell').inert,true);assert.match(frame.src,/theme=rose&return=screen&code=ABCDEF&embedded=1/);
 const source=frame.src;assert.equal(api.arm(true,1000),true);assert.equal(node('tvAutoOverlay').hidden,true);assert.equal(frame.src,source);assert.equal(node('tvAutoButton').attrs['aria-pressed'],'true');
 api.receive({origin:'https://other.example',source:frame.contentWindow,data:{type:'kuranty:midnight-ready'}});assert.equal(node('tvAutoOverlay').dataset.frameReady,'false');
 api.receive({origin,source:frame.contentWindow,data:{type:'kuranty:midnight-ready'}});assert.equal(node('tvAutoOverlay').dataset.frameReady,'true');
 assert.equal(api.check(5999),false);assert.equal(api.check(6000),true);assert.equal(node('tvAutoOverlay').hidden,false);assert.equal(node('tvAutoHead').dataset.showing,'true');assert.equal(messages.at(-1).message.type,'kuranty:midnight-focus');assert.equal(messages.at(-1).target,origin);assert.equal(messages.at(-2).message.type,'kuranty:midnight-preview');assert.equal(api.check(6100),false);events['tvAutoFrame:load']();assert.equal(messages.at(-1).message.type,'kuranty:midnight-preview');
 api.receive({origin:'https://other.example',source:frame.contentWindow,data:{type:'kuranty:midnight-close'}});assert.equal(node('tvAutoOverlay').hidden,false);
 api.receive({origin,source:{},data:{type:'kuranty:midnight-close'}});assert.equal(node('tvAutoOverlay').hidden,false);
 api.receive({origin,source:frame.contentWindow,data:{type:'kuranty:midnight-close'}});assert.equal(node('tvAutoOverlay').hidden,true);assert.equal(node('shell').inert,false);assert.equal(node('tvAutoOverlay').dataset.frameReady,'false');assert.equal(frame.src,'');assert.equal(api.check(6200),false);
});
test('real midnight triggers only for an explicitly armed screen and never twice',()=>{
 const {api,node,messages}=controller(),t=new Date(2027,0,1).getTime();
 api.setScreen('screen','ABCDEF','forest');assert.equal(api.check(t-10000),false);api.open();api.arm(false,t-100000);
 api.setScreen('screen','ABCDEF','rose');assert.equal(messages.at(-1).message.type,'kuranty:midnight-theme');assert.equal(messages.at(-1).message.theme,'rose');
 assert.equal(api.check(t-10001),false);assert.equal(api.check(t-10000),true);assert.equal(node('tvAutoOverlay').hidden,false);assert.equal(api.check(t),false);
 api.close();assert.equal(api.check(t),false);api.open();api.arm(false,t-100);api.setScreen('play','ABCDEF','rose');assert.equal(node('tvAutoOverlay').hidden,true);assert.equal(api.check(t),false);
});
test('only countdown can be embedded same-origin; all game roles remain protected from frames',async()=>{
 const countdown=await worker.fetch(new Request('https://game.example/midnight'),{}), game=await worker.fetch(new Request('https://game.example/screen?code=ABCDEF'),{});
 assert.match(countdown.headers.get('content-security-policy'),/frame-ancestors 'self'/);assert.match(game.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.ok(page.includes(tvAutoMarkup));assert.match(page,/id="tvAutoButton"/);
});
