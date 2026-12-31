// Device-local calendar. Rehearsal has no effect on a room or the actual midnight.
export function midnightState(nowMs, previewEnd=null) {
  const n=new Date(nowMs), year=n.getFullYear();
  if(previewEnd!==null){
    const seconds=Math.max(0,Math.ceil((previewEnd-nowMs)/1000));
    return {seconds,year:n.getMonth()===0&&n.getDate()===1?year:year+1,finished:seconds===0,preview:true};
  }
  if(n.getMonth()===0&&n.getDate()===1&&n.getHours()<6)return {seconds:0,year,finished:true,preview:false};
  const target=new Date(year+1,0,1,0,0,0,0), seconds=Math.max(0,Math.ceil((target.getTime()-nowMs)/1000));
  return {seconds,year:year+1,finished:false,preview:false};
}
// Absolute timestamps make the finale robust to delayed render ticks, not just perfect setInterval callbacks.
export function midnightScene(nowMs,previewEnd=null,stateFn=midnightState){
  const v=stateFn(nowMs,previewEnd);
  const target=previewEnd??new Date(v.year,0,1,0,0,0,0).getTime();
  const elapsed=v.finished?Math.max(0,nowMs-target):0;
  const phase=v.finished?(elapsed<45000?'finale':'greeting'):(v.seconds<=10?'countdown':'clock');
  return {...v,phase,elapsed,bellIndex:phase==='finale'&&elapsed<12000?Math.floor(elapsed/1000):-1};
}
// Five deliberate beats, time-based so a slow machine or a hidden tab cannot extend the show.
export function celebrationPlan(elapsedMs){
  const t=Math.max(0,elapsedMs)/1000;
  if(t<5)return {chapter:'opening',interval:520,count:2,styles:['peony','ring'],confetti:false,fountains:false};
  if(t<12)return {chapter:'chimes',interval:680,count:2,styles:['peony','palm','ring'],confetti:false,fountains:true};
  if(t<24)return {chapter:'gold',interval:620,count:2,styles:['willow','willow','palm'],confetti:true,fountains:true};
  if(t<34)return {chapter:'color',interval:450,count:2,styles:['peony','ring','palm','crackle'],confetti:true,fountains:false};
  if(t<43)return {chapter:'grand',interval:320,count:3,styles:['willow','peony','ring','crackle'],confetti:true,fountains:true};
  return {chapter:'close',interval:1000,count:0,styles:[],confetti:false,fountains:false};
}
function midnightClient(midnightState,sceneFn,showPlan){
  const scene=(now,preview)=>sceneFn(now,preview,midnightState);
  const root=document.documentElement,$=id=>document.getElementById(id),pad=n=>String(n).padStart(2,'0');
  const query=new URLSearchParams(location.search),requested=query.get('theme');
  root.dataset.theme=(requested??root.dataset.theme)==='rose'?'rose':'forest';
  let previewEnd=root.dataset.preview==='true'?Date.now()+10000:null,lastCue=null,enabled=false,audio=null,previousPhase=null,playing=false,anim=0,particles=[],nextBurst=0,lastFrame=0,w=1,h=1;
  let reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas=$('fireworks'),ctx=canvas.getContext('2d',{alpha:true});
  const palettes={forest:['#ffda69','#fff7d1','#6fe4a9','#ffa76d','#80cfff','#f8a5d7','#d6b4ff'],rose:['#ffd6db','#fff3e3','#e7b0ec','#ff8d97','#ffe09b','#bda8ff','#91d6f5']};
  function resize(){const d=Math.min(devicePixelRatio||1,2),box=canvas.getBoundingClientRect();w=Math.max(1,box.width);h=Math.max(1,box.height);canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx?.setTransform(d,0,0,d,0,0)}
  window.addEventListener('resize',resize);resize();
  function tone(hz,vol,decay,type='sine'){
    if(!enabled||!audio||audio.state!=='running')return;
    try{const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=hz;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+decay);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+decay+.03)}catch{}
  }
  // Original sound effects only: a soft countdown knock and twelve identical resonant bell impacts.
  function tickSound(){tone(550,.04,.13);tone(165,.025,.18)}
  function bell(){for(const [hz,vol,decay] of [[196,.13,1.8],[394,.075,1.4],[586,.044,.95],[821,.024,.7],[1035,.012,.55]])tone(hz,vol,decay)}
  // Non-melodic, gentle pyrotechnic sound texture. Effects obey the same explicit sound toggle.
  function boom(){if(!enabled||!audio||audio.state!=='running')return;try{
    if(audio.currentTime-lastBoom<.45)return;lastBoom=audio.currentTime;
    const t=audio.currentTime,n=Math.floor(audio.sampleRate*.55),buffer=audio.createBuffer(1,n,audio.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<n;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);
    const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();src.buffer=buffer;filter.type='lowpass';filter.frequency.value=560;gain.gain.setValueAtTime(.055,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.52);src.connect(filter);filter.connect(gain);gain.connect(audio.destination);src.start(t);
  }catch{}}
  const positions=[[.11,.22],[.88,.21],[.18,.66],[.82,.64],[.32,.14],[.68,.15],[.10,.44],[.90,.43],[.26,.79],[.74,.81],[.43,.10],[.57,.10]];
  const choice=a=>a[Math.floor(Math.random()*a.length)],random=(a,b)=>a+Math.random()*(b-a);
  function spark(x,y,vx,vy,color,life,size,kind='star'){
    if(particles.length>=Math.round(1550*quality))return;
    particles.push({x,y,vx,vy,life,max:life,color,size,kind,phase:Math.random()*6.28});
  }
  function releaseBurst(x,y,kind='peony',scale=1){
    const colors=palettes[root.dataset.theme],color=kind==='willow'?'#ffcd68':choice(colors),accent=kind==='willow'?'#fff5b4':choice(colors);
    const count=Math.floor((kind==='palm'?36:kind==='willow'?100:kind==='ring'?72:86)*quality);
    for(let i=0;i<count;i++){
      const angle=Math.PI*2*i/count+random(-.045,.045),speed=(kind==='ring'?random(200,218):kind==='willow'?random(90,240):kind==='palm'?random(100,270):random(95,285))*scale;
      spark(x,y,Math.cos(angle)*speed,Math.sin(angle)*speed,i%7===0?accent:color,kind==='willow'?random(2.4,4.1):random(1.35,2.4),kind==='palm'?random(2.5,4):random(1.4,2.9),kind);
    }
    // A brighter inner core fills the gaps in the outer crown.
    for(let i=0;i<Math.floor(22*quality);i++){const angle=random(0,Math.PI*2),speed=random(45,105)*scale;spark(x,y,Math.cos(angle)*speed,Math.sin(angle)*speed,'#fff5cc',random(.6,1.3),random(1.4,2.5),'core')}
    boom();
  }
  function launchRocket(target,kind,scale=1){
    if(rockets.length>=12)return;
    const targetX=w*target[0],targetY=h*target[1],fromX=targetX+random(-.10,.10)*w;
    rockets.push({x:fromX,y:h*1.03,fromX,fromY:h*1.03,targetX,targetY,age:0,duration:random(.48,.95),kind,scale,trail:[]});
  }
  function spawnConfetti(count){
    const colors=palettes[root.dataset.theme];
    for(let i=0;i<count&&confetti.length<Math.round(160*quality);i++){
      // Confetti falls along the stage edges rather than obscuring the year and greeting.
      const left=Math.random()<.5,x=w*(left?random(.03,.25):random(.75,.97));
      confetti.push({x,y:random(-55,-8),vx:random(-30,30),vy:random(42,112),life:random(5,9),r:random(0,Math.PI),spin:random(-4,4),color:choice(colors),size:random(4,9),phase:random(0,6.28)});
    }
  }
  function fountain(){
    for(const sign of [-1,1]){const x=w*(sign<0?.12:.88),y=h*.93,angle= -Math.PI/2+sign*random(.1,.55);const speed=random(h*.2,h*.46);spark(x,y,Math.cos(angle)*speed,Math.sin(angle)*speed,choice(['#ffd77d','#fff3ce','#ffa85b']),random(1.0,1.9),random(1.1,2.4),'willow')}
  }
  function frame(t){
    if(!playing||reduce||!ctx)return;
    const rawDt=Math.max(.001,(t-lastFrame)/1000||.016),dt=Math.min(.05,rawDt);lastFrame=t;
    if(rawDt>.055)quality=Math.max(.5,quality-.012);else if(rawDt<.022)quality=Math.min(1,quality+.0015);
    const elapsed=t-showStarted,plan=showPlan(elapsed),scale=Math.max(.65,Math.min(1.45,w/1100));
    if(plan.chapter!==chapter){chapter=plan.chapter;if(chapter==='gold'||chapter==='grand')spawnConfetti(Math.floor(28*quality));nextBurst=t}
    if(t>=nextBurst&&plan.count){for(let i=0;i<plan.count;i++){const pos=positions[(Math.floor(Math.random()*6)*2+i)%positions.length];launchRocket(pos,choice(plan.styles),scale)}nextBurst=t+plan.interval+random(0,120)}
    if(plan.confetti&&Math.random()<dt*12)spawnConfetti(3);
    if(plan.fountains&&Math.random()<dt*30)fountain();
    ctx.clearRect(0,0,w,h);ctx.lineCap='round';ctx.globalCompositeOperation='lighter';
    const activeRockets=[];
    for(const r of rockets){const oldX=r.x,oldY=r.y;r.age+=dt;const k=Math.min(1,r.age/r.duration),ease=1-Math.pow(1-k,1.65);r.x=r.fromX+(r.targetX-r.fromX)*ease+Math.sin(k*Math.PI)*18;r.y=r.fromY+(r.targetY-r.fromY)*ease;r.trail.push([oldX,oldY]);if(r.trail.length>11)r.trail.shift();
      for(let i=1;i<r.trail.length;i++){ctx.globalAlpha=(i/r.trail.length)*.6;ctx.strokeStyle='#ffce79';ctx.lineWidth=2.3;ctx.beginPath();ctx.moveTo(...r.trail[i-1]);ctx.lineTo(...r.trail[i]);ctx.stroke()}
      ctx.globalAlpha=.95;ctx.fillStyle='#fff9db';ctx.beginPath();ctx.arc(r.x,r.y,2.8,0,Math.PI*2);ctx.fill();
      if(k>=1)releaseBurst(r.targetX,r.targetY,r.kind,r.scale);else activeRockets.push(r);
    }
    rockets=activeRockets;
    const live=[];
    for(const p of particles){const x=p.x,y=p.y;p.life-=dt;if(p.life<=0)continue;const drag=p.kind==='willow'?.991:.984;p.vx*=Math.pow(drag,dt*60);p.vy=p.vy*Math.pow(drag,dt*60)+(p.kind==='willow'?88:60)*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
      const alpha=Math.min(1,p.life/.72),tail=p.kind==='willow'?5.5:p.kind==='palm'?4.3:3.1;
      ctx.globalAlpha=alpha*.26;ctx.lineWidth=p.size*2.7;ctx.strokeStyle=p.color;ctx.beginPath();ctx.moveTo(x-p.vx*dt*tail,y-p.vy*dt*tail);ctx.lineTo(p.x,p.y);ctx.stroke();
      ctx.globalAlpha=alpha*.84;ctx.lineWidth=p.size;ctx.beginPath();ctx.moveTo(x-p.vx*dt*tail*.72,y-p.vy*dt*tail*.72);ctx.lineTo(p.x,p.y);ctx.stroke();
      if(p.kind==='crackle'&&Math.random()<dt*3){ctx.globalAlpha=alpha*.7;ctx.fillStyle='#fff9de';ctx.fillRect(p.x-1,p.y-1,2.5,2.5)}
      live.push(p)
    }
    particles=live;ctx.globalCompositeOperation='source-over';const floating=[];
    for(const p of confetti){p.life-=dt;if(p.life<=0||p.y>h+30)continue;p.x+=(p.vx+Math.sin(t*.002+p.phase)*25)*dt;p.y+=p.vy*dt;p.r+=p.spin*dt;ctx.globalAlpha=Math.min(.85,p.life);ctx.fillStyle=p.color;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.r);ctx.fillRect(-p.size*.5,-p.size*.27,p.size*Math.max(.2,Math.abs(Math.cos(p.r))),p.size*.55);ctx.restore();floating.push(p)}
    confetti=floating;ctx.globalAlpha=1;
    anim=requestAnimationFrame(frame);
  }
  function stopEffects(){playing=false;if(anim)cancelAnimationFrame(anim);anim=0;particles=[];rockets=[];confetti=[];chapter=null;ctx?.clearRect(0,0,w,h)}
  function startEffects(elapsed=0){if(reduce||!ctx)return;stopEffects();resize();playing=true;lastFrame=performance.now();showStarted=lastFrame-elapsed;nextBurst=lastFrame;quality=1;if(elapsed<1200){releaseBurst(w*.10,h*.24,'ring',1.05);releaseBurst(w*.90,h*.23,'peony',1.05);releaseBurst(w*.22,h*.65,'willow',.85);releaseBurst(w*.78,h*.65,'willow',.85);spawnConfetti(24)}anim=requestAnimationFrame(frame)}
  function render(){
    const now=Date.now(),v=scene(now,previewEnd),s=v.seconds,d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);
    $('hours').textContent=pad(h);$('minutes').textContent=pad(m);$('seconds').textContent=pad(s%60);
    $('days').textContent=d>0?d+' дн. до полуночи':'До полуночи';
    $('preview-state').textContent=v.preview?'Репетиция. Реальные часы не изменены.':'Местное время этого устройства';
    $('year').textContent=v.year;$('greeting-year').textContent=v.year;
    $('clock').hidden=v.phase!=='clock';$('last-ten').hidden=v.phase!=='countdown';$('greeting').hidden=!v.finished;
    $('preview').textContent=v.preview?'Вернуться к реальному времени':'Репетиция: 10 секунд';
    document.body.dataset.phase=v.phase;
    if(v.phase==='countdown'){
      if($('last-value').textContent!==String(s)){$('last-value').textContent=s;$('last-value').classList.remove('beat');void $('last-value').offsetWidth;$('last-value').classList.add('beat')}
      $('count-ring').style.strokeDashoffset=String(1-s/10);
      if(lastCue!=='tick:'+s){lastCue='tick:'+s;tickSound()}
    }
    if(v.phase==='finale'){
      if(previousPhase!=='finale')startEffects(v.elapsed);
      const bellNumber=v.bellIndex<0?12:v.bellIndex+1;
      const message=v.bellIndex<0?(v.elapsed>=34000?'Финальный залп!':'За новый год!'):'Бой часов '+bellNumber+' из 12';if($('bell-label').textContent!==message)$('bell-label').textContent=message;
      $('bell-progress').style.width=(bellNumber/12*100)+'%';
      if(v.bellIndex>=0&&lastCue!=='bell:'+v.bellIndex){lastCue='bell:'+v.bellIndex;bell()}
    }else if(previousPhase==='finale')stopEffects();
    if(v.phase==='greeting'){$('bell-label').textContent='Пусть этот год будет счастливым.';$('bell-progress').style.width='100%'}
    previousPhase=v.phase;
  }
  $('preview').addEventListener('click',()=>{stopEffects();previewEnd=previewEnd===null?Date.now()+10000:null;lastCue=null;previousPhase=null;render()});
  $('chime').addEventListener('click',async()=>{if(enabled){enabled=false;try{await audio?.suspend()}catch{}}else try{const C=window.AudioContext||window.webkitAudioContext;if(C){audio=audio||new C();await audio.resume();enabled=audio.state==='running'}}catch{}$('chime').textContent=enabled?'Выключить звук':'Включить звук';$('chime').setAttribute('aria-pressed',String(enabled));if(enabled)tickSound()});
  $('motion').addEventListener('click',()=>{reduce=!reduce;document.body.classList.toggle('reduced',reduce);$('motion').textContent=reduce?'Включить салют':'Остановить салют';$('motion').setAttribute('aria-pressed',String(!reduce));if(reduce)stopEffects();else if(previousPhase==='finale')startEffects(scene(Date.now(),previewEnd).elapsed)});
  document.body.classList.toggle('reduced',reduce);$('motion').textContent=reduce?'Включить салют':'Остановить салют';$('motion').setAttribute('aria-pressed',String(!reduce));
  $('fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}});
  document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'Выйти из полного экрана':'Во весь экран'});
  const returnMode=query.get('return'),roomCode=query.get('code');if(['host','screen'].includes(returnMode)&&/^[A-Z0-9]{6,12}$/.test(roomCode||''))$('back-game').href='/'+returnMode+'?code='+encodeURIComponent(roomCode);
  const inFrame=window.parent!==window, targetOrigin=query.get('embedded')==='1'?location.origin:'*';
  function tellParent(type){if(inFrame)window.parent.postMessage({type},targetOrigin)}
  $('back-game').addEventListener('click',e=>{if(inFrame){e.preventDefault();tellParent('kuranty:midnight-close')}});
  window.addEventListener('keydown',e=>{if(inFrame&&e.key==='Escape'&&!document.fullscreenElement){e.preventDefault();tellParent('kuranty:midnight-close')}});
  // Only accept same-origin messages from the known parent TV screen; offline uses its own anonymous srcdoc.
  if(query.get('embedded')==='1'&&window.parent!==window)window.addEventListener('message',e=>{
    if(e.origin!==location.origin||e.source!==window.parent)return;
    const type=e.data?.type;if(type==='kuranty:midnight-reset'||type==='kuranty:midnight-preview'){stopEffects();previewEnd=type==='kuranty:midnight-preview'?Date.now()+10000:null;lastCue=null;previousPhase=null;render()}
    else if(type==='kuranty:midnight-focus')$('back-game').focus?.();
    else if(type==='kuranty:midnight-theme'&&['rose','forest'].includes(e.data.theme))root.dataset.theme=e.data.theme;
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopEffects();else{previousPhase=null;render()}});
  render();setInterval(render,100);tellParent('kuranty:midnight-ready');
}
const midnightCss=`
*{box-sizing:border-box}[hidden]{display:none!important}:root{color-scheme:dark;--bg:#082f25;--surface:#103b30;--final:#061d19;--gold:#ffda69;--ink:#fff8e4;--muted:#bad0c1;--line:#416655;background:var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI",sans-serif}html{scrollbar-color:var(--line) var(--bg)}body{margin:0;min-height:100svh;display:flex;flex-direction:column;position:relative;isolation:isolate}header,footer{margin:0 clamp(16px,4vw,70px);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px 0;color:var(--muted);font-size:clamp(14px,1.3vw,18px);z-index:2}header{border-bottom:1px solid var(--line)}footer{border-top:1px solid var(--line)}a{color:inherit;text-underline-offset:4px}button{font:inherit;color:var(--ink);border:1px solid var(--line);background:var(--surface);min-height:44px;padding:.6em 1em;border-radius:6px;cursor:pointer}button:hover,button:focus-visible{border-color:var(--gold);color:var(--gold)}button:focus-visible,a:focus-visible{outline:2px solid var(--gold);outline-offset:3px}button[aria-pressed=true]{border-color:var(--gold)}main{flex:1;display:grid;align-content:center;justify-items:center;text-align:center;padding:clamp(18px,4vw,64px);min-height:0;z-index:1}h1,p{margin:0}h1{font-weight:650;font-size:clamp(26px,4.4vw,78px);line-height:1.1;letter-spacing:normal}.caption{font-size:clamp(16px,1.6vw,24px);color:var(--muted);margin:0 0 16px}.digits{font:650 clamp(42px,12vw,205px)/1 system-ui,sans-serif;letter-spacing:.01em;color:var(--gold);display:flex;align-items:baseline;gap:clamp(4px,1.3vw,28px);justify-content:center;font-variant-numeric:tabular-nums;margin:clamp(18px,3vw,48px) 0 12px}.digits span{min-width:2ch}.digits i{font-style:normal;font-size:.55em;align-self:center;line-height:1.2;color:var(--muted)}.labelrow{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));color:var(--muted);font-weight:500;font-size:clamp(14px,1.5vw,25px)}footer>div{display:flex;gap:8px;flex-wrap:wrap}#fireworks{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;visibility:hidden}body[data-phase=finale]>#fireworks{visibility:visible}body[data-phase=countdown],body[data-phase=finale],body[data-phase=greeting]{background:var(--final)}.countdown-disc{position:relative;width:min(64vw,52vh,500px);aspect-ratio:1;margin:16px auto;display:grid;place-items:center}.countdown-disc svg{width:100%;height:100%;position:absolute;inset:0;transform:rotate(-90deg);fill:none;stroke-width:1.2}.ring-track{stroke:var(--line)}#count-ring{stroke:var(--gold);stroke-dasharray:1;stroke-dashoffset:0;stroke-linecap:round;transition:stroke-dashoffset .2s linear}#last-value{font-size:min(34vw,30vh,280px);font-weight:650;line-height:1;color:var(--gold);font-variant-numeric:tabular-nums}.count-label{font-size:clamp(16px,2.1vw,30px);color:var(--muted)}#greeting{width:min(100%, 1120px)}#greeting h1{font-size:clamp(44px,9vw,146px);color:var(--ink);text-wrap:balance;font-weight:650;line-height:1.05}#greeting-year{font-size:clamp(98px,20vw,300px);line-height:.96;color:var(--gold);font-weight:650;font-variant-numeric:tabular-nums;letter-spacing:.025em;margin:0 0 18px}.year-message{font-size:clamp(18px,2.7vw,34px);color:var(--muted);margin-top:22px}.bell-meter{width:min(300px,80%);height:4px;background:var(--line);border-radius:4px;overflow:hidden;margin:12px auto}.bell-meter span{display:block;width:0;height:100%;background:var(--gold);transition:width .25s ease}body.reduced #fireworks{visibility:hidden}.reduced .beat{animation:none!important}.reduced #count-ring,.reduced .bell-meter span{transition:none}:root[data-theme=rose]{--bg:#2b1523;--surface:#46263b;--final:#22101e;--gold:#ffd6db;--ink:#fff4ee;--muted:#e3c4d5;--line:#805266}@media(max-width:550px){.digits{font-size:clamp(37px,12.5vw,70px);gap:3px}header,footer{margin:0 12px;font-size:14px}main{padding:14px}.caption{margin-bottom:10px}.countdown-disc{width:min(76vw,44vh)}#last-value{font-size:min(40vw,25vh)}footer>div{gap:6px}button{padding:.5em .7em}}@media(prefers-reduced-motion:no-preference){.beat{animation:beat .32s ease-out}@keyframes beat{0%{transform:scale(.94)}100%{transform:scale(1)}}}
`;
const midnightMarkup='<canvas id="fireworks" aria-hidden="true"></canvas><header><a id="back-game" href="/">Вернуться в игру</a><button type="button" id="fullscreen">Во весь экран</button></header><main><section id="clock"><p class="caption" id="days">До полуночи</p><h1>Встречаем <span id="year">2027</span> год</h1><div class="digits" aria-label="Часы, минуты, секунды до Нового года"><span id="hours">00</span><i>:</i><span id="minutes">00</span><i>:</i><span id="seconds">00</span></div><div class="labelrow" aria-hidden="true"><span>Часы</span><span>Минуты</span><span>Секунды</span></div></section><section id="last-ten" hidden><h1>Встречаем Новый год</h1><div class="countdown-disc"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring-track" cx="50" cy="50" r="48"/><circle id="count-ring" cx="50" cy="50" r="48" pathLength="1"/></svg><strong id="last-value" aria-live="off">10</strong></div><p class="count-label">секунд до полуночи</p></section><section id="greeting" hidden><p id="greeting-year">2027</p><h1>С Новым годом!</h1><div class="bell-meter" aria-hidden="true"><span id="bell-progress"></span></div><p class="year-message" id="bell-label" aria-live="polite">Новый год наступил</p></section></main><footer><span id="preview-state">Местное время этого устройства</span><div><button id="chime" type="button" aria-pressed="false">Включить звук</button><button id="motion" type="button" aria-pressed="true">Остановить салют</button><button id="preview" type="button">Репетиция: 10 секунд</button></div></footer>';
export const midnightPage='<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#082f25"><title>Куранты · До полуночи</title><style>'+midnightCss+'</style></head><body>'+midnightMarkup+'<script>('+midnightClient.toString()+')(('+midnightState.toString()+'),('+midnightScene.toString()+'),('+celebrationPlan.toString()+'))</script></body></html>';
