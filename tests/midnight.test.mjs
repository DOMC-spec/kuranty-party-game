import test from 'node:test';
import assert from 'node:assert/strict';
import {midnightState,midnightPage} from '../worker/midnight.mjs';
test('local midnight count follows device local year and celebrates after midnight',()=>{
 const sec=new Date(2026,11,31,23,59,59).getTime();
 assert.deepEqual(midnightState(sec),{seconds:1,year:2027,finished:false,preview:false});
 assert.deepEqual(midnightState(sec+1000),{seconds:0,year:2027,finished:true,preview:false});
 assert.equal(midnightState(new Date(2027,0,1,6).getTime()).year,2028);
});
test('rehearsal has no effect on the real device clock and no external assets',()=>{
 const n=new Date(2026,11,30,12).getTime();
 assert.equal(midnightState(n,n+10000).seconds,10);assert.equal(midnightState(n+10000,n+10000).finished,true);
 assert.equal(midnightState(n+10000).finished,false);
 assert.match(midnightPage,/Репетиция/);assert.doesNotMatch(midnightPage,/(src|href)=["']https?:/);
});

import {midnightScene} from '../worker/midnight.mjs';
import vm from 'node:vm';
test('the last ten seconds and twelve bell cues follow absolute time without altering device time',()=>{
 const t=new Date(2027,0,1).getTime();
 assert.equal(midnightScene(t-10001).phase,'clock');
 assert.equal(midnightScene(t-10000).phase,'countdown');
 assert.equal(midnightScene(t-1).seconds,1);
 for(let i=0;i<12;i++){
  const s=midnightScene(t+i*1000+387);
  assert.equal(s.phase,'finale');assert.equal(s.bellIndex,i);
 }
 assert.equal(midnightScene(t+12000).bellIndex,-1);
 assert.equal(midnightScene(t+44999).phase,'finale');
 assert.equal(midnightScene(t+45000).phase,'greeting');
 const n=t-60000;
 assert.equal(midnightScene(n,n+10000).phase,'countdown');
 assert.equal(midnightScene(n+11000,n+10000).bellIndex,1);
 assert.equal(midnightScene(n+11000).phase,'clock');
});
test('serialized midnight client renders rehearsal, canvas and bell progression, and returns to real time',()=>{
 const script=midnightPage.split('<script>')[1].split('</script>')[0],events={},nodes=new Map();
 let now=new Date(2026,11,30,12).getTime(),render,frames=0;
 const canvas={getContext:()=>({setTransform(){},clearRect(){}}),getBoundingClientRect:()=>({width:1200,height:800})};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:false,style:{},classList:{add(){},remove(){},toggle(){}},addEventListener(k,f){events[id+':'+k]=f},setAttribute(){},offsetWidth:30,...(id==='fireworks'?canvas:{})});return nodes.get(id)};
 const date=class extends Date{static now(){return now}};
 const document={documentElement:{dataset:{}},body:{dataset:{},classList:{toggle(){}}},getElementById:node,addEventListener(){}};
 const window={matchMedia(){return {matches:false}},addEventListener(){}};window.parent=window;
 const context={document,window,location:{search:'?theme=rose'},URLSearchParams,Date:date,devicePixelRatio:1,performance:{now:()=>0},requestAnimationFrame:()=>++frames,cancelAnimationFrame(){},setInterval(f){render=f}};
 vm.runInNewContext(script,context);
 assert.equal(document.documentElement.dataset.theme,'rose');assert.equal(document.body.dataset.phase,'clock');
 events['preview:click']();assert.equal(document.body.dataset.phase,'countdown');assert.equal(node('last-value').textContent,10);
 now+=10000;render();assert.equal(document.body.dataset.phase,'finale');assert.equal(node('bell-label').textContent,'Бой часов 1 из 12');assert.ok(frames>0);
 now+=11000;render();assert.equal(node('bell-label').textContent,'Бой часов 12 из 12');
 now+=35000;render();assert.equal(document.body.dataset.phase,'greeting');
 events['preview:click']();assert.equal(document.body.dataset.phase,'clock');assert.equal(node('greeting').hidden,true);
});
test('sound is opt-in and each elapsed bell is emitted once, not repeated by render ticks',async()=>{
 const script=midnightPage.split('<script>')[1].split('</script>')[0],events={},nodes=new Map();let now=new Date(2026,11,30,12).getTime(),render,tones=0;
 const node=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:false,style:{},classList:{add(){},remove(){},toggle(){}},addEventListener(k,f){events[id+':'+k]=f},setAttribute(){},offsetWidth:30,...(id==='fireworks'?{getContext:()=>null,getBoundingClientRect:()=>({width:1200,height:800})}:{})});return nodes.get(id)};
 class AudioContext{constructor(){this.state='suspended';this.currentTime=0;this.destination={}}async resume(){this.state='running'}async suspend(){this.state='suspended'}createOscillator(){return {frequency:{},connect(){},start(){tones++},stop(){}}}createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}}
 const date=class extends Date{static now(){return now}};
 const document={documentElement:{dataset:{}},body:{dataset:{},classList:{toggle(){}}},getElementById:node,addEventListener(){}};
 const window={AudioContext,matchMedia(){return {matches:true}},addEventListener(){}};window.parent=window;
 vm.runInNewContext(script,{document,window,location:{search:''},URLSearchParams,Date:date,devicePixelRatio:1,performance:{now:()=>0},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setInterval(f){render=f}});
 events['preview:click']();assert.equal(tones,0);
 await events['chime:click']();assert.equal(tones,2);
 now+=10000;render();assert.equal(tones,7);
 now+=100;render();assert.equal(tones,7);
 now+=900;render();assert.equal(tones,12);
 await events['chime:click']();now+=1000;render();assert.equal(tones,12);
 assert.equal(node('motion').textContent,'Включить салют');
});
import {celebrationPlan} from '../worker/midnight.mjs';
test('the 45-second show contains five distinct choreography stages and closes without new launches',()=>{
 assert.equal(celebrationPlan(0).chapter,'opening');assert.equal(celebrationPlan(5000).chapter,'chimes');
 assert.equal(celebrationPlan(12000).chapter,'gold');assert.ok(celebrationPlan(12000).fountains);
 assert.equal(celebrationPlan(24000).chapter,'color');assert.ok(celebrationPlan(24000).confetti);
 assert.equal(celebrationPlan(34000).chapter,'grand');assert.equal(celebrationPlan(34000).count,3);
 assert.equal(celebrationPlan(43000).count,0);assert.equal(celebrationPlan(45000).chapter,'close');
});
test('full choreography animates rockets, trails, confetti and shuts down without runaway animation',()=>{
 const script=midnightPage.split('<script>')[1].split('</script>')[0],events={},nodes=new Map();let now=new Date(2026,11,30,12).getTime(),render,frameCallback,perf=0,cancels=0,strokes=0,rockets=0,confetti=0,clears=0;
 const ctx={setTransform(){},clearRect(){clears++},beginPath(){},moveTo(){},lineTo(){},stroke(){strokes++},arc(){rockets++},fill(){},fillRect(){confetti++},save(){},restore(){},translate(){},rotate(){}};
 const node=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:false,style:{},classList:{add(){},remove(){},toggle(){}},addEventListener(k,f){events[id+':'+k]=f},setAttribute(){},offsetWidth:30,...(id==='fireworks'?{getContext:()=>ctx,getBoundingClientRect:()=>({width:1280,height:720})}:{})});return nodes.get(id)};
 const date=class extends Date{static now(){return now}};
 const document={documentElement:{dataset:{}},body:{dataset:{},classList:{toggle(){}}},getElementById:node,addEventListener(){}};
 const window={matchMedia(){return {matches:false}},addEventListener(){}};window.parent=window;
 vm.runInNewContext(script,{document,window,location:{search:''},URLSearchParams,Date:date,devicePixelRatio:1,performance:{now:()=>perf},requestAnimationFrame:f=>{frameCallback=f;return 1},cancelAnimationFrame(){cancels++;frameCallback=null},setInterval(f){render=f}});
 events['preview:click']();now+=10000;render();
 for(let i=0;i<45*30;i++){const f=frameCallback;if(f)f(perf+=1000/30);now+=1000/30;if(i%3===0)render()}
 assert.ok(strokes>10000);assert.ok(rockets>100);assert.ok(confetti>100);assert.ok(strokes<4000000,'bounded renderer');
 assert.ok(clears>100);now+=1000;render();assert.equal(document.body.dataset.phase,'greeting');assert.equal(frameCallback,null);assert.ok(cancels>0);
 events['preview:click']();events['preview:click']();now+=10000;render();assert.ok(frameCallback);events['motion:click']();assert.equal(frameCallback,null);
});
test('embedded countdown announces ready, handles only trusted parent focus, and allows Escape or return link',()=>{
 const script=midnightPage.split('<script>')[1].split('</script>')[0],events={},nodes=new Map(),posts=[];
 const node=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:false,style:{},classList:{add(){},remove(){},toggle(){}},addEventListener(k,f){events[id+':'+k]=f},setAttribute(){},offsetWidth:30,focus(){this.focused=true},...(id==='fireworks'?{getContext:()=>null,getBoundingClientRect:()=>({width:1000,height:700})}:{})});return nodes.get(id)};
 const document={documentElement:{dataset:{}},body:{dataset:{},classList:{toggle(){}}},getElementById:node,addEventListener(){}};
 const origin='https://game.example',parent={postMessage:(data,target)=>posts.push({data,target})};
 const window={parent,matchMedia(){return {matches:true}},addEventListener(k,f){events['win:'+k]=f}};
 vm.runInNewContext(script,{document,window,location:{search:'?embedded=1',origin},URLSearchParams,Date,devicePixelRatio:1,performance:{now:()=>0},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setInterval(){}});
 assert.equal(posts[0].data.type,'kuranty:midnight-ready');assert.equal(posts[0].target,origin);
 events['win:message']({origin:'https://other.example',source:parent,data:{type:'kuranty:midnight-focus'}});assert.equal(node('back-game').focused,undefined);
 events['win:message']({origin,source:parent,data:{type:'kuranty:midnight-focus'}});assert.equal(node('back-game').focused,true);
 let stopped=false;document.fullscreenElement={};events['win:keydown']({key:'Escape',preventDefault(){stopped=true}});assert.equal(stopped,false);assert.equal(posts.length,1);
 document.fullscreenElement=null;events['win:keydown']({key:'Escape',preventDefault(){stopped=true}});assert.equal(stopped,true);assert.equal(posts.at(-1).data.type,'kuranty:midnight-close');assert.equal(posts.at(-1).target,origin);
 events['back-game:click']({preventDefault(){}});assert.equal(posts.at(-1).data.type,'kuranty:midnight-close');
});
