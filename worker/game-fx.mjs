// Effects reflect already-authoritative game outcomes; they never change a score or trigger a round.
export function gameEffectKey(state,role,room=''){
 if(!state||!['host','screen','offline'].includes(role))return '';
 let key='';
 if(state.phase==='revealed'&&state.result?.correct===true)key='correct:'+String(state.questionInstance??state.question?.id??state.round)+':'+String(state.result.playerId??'');
 else if((state.phase==='mini'||state.phase==='miniResult')&&Array.isArray(state.mini?.results)&&state.mini.results.some(p=>p.won))key='bonus:'+state.mini.id;
 else if(state.phase==='finished'&&state.players?.length)key='finish:'+String(state.round)+':'+state.players.map(p=>p.id+':'+p.score).sort().join(',');
 return key?room+'|'+key:'';
}
export const gameFxCss=`
.game-fx{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:500;contain:strict}.game-fx i{position:absolute;top:-16px;left:var(--x);width:var(--w);height:var(--h);background:var(--c);border-radius:1px;opacity:0;animation:game-ribbon var(--duration) cubic-bezier(.15,.55,.42,1) var(--delay) forwards;will-change:transform,opacity}.game-fx[data-kind=correct] i{top:12%;animation-name:game-pop}.game-fx[data-kind=bonus] i{top:10%;animation-name:game-pop}.game-fx[data-kind=finish] i{animation-name:game-ribbon}@keyframes game-ribbon{0%{opacity:0;transform:translate(0,-20px) rotate(0)}12%{opacity:.9}75%{opacity:.8}100%{opacity:0;transform:translate(var(--drift),91vh) rotate(var(--spin))}}@keyframes game-pop{0%{opacity:0;transform:translate(0,-40px) rotate(0) scale(.5)}22%{opacity:.95}100%{opacity:0;transform:translate(var(--drift),34vh) rotate(var(--spin)) scale(.8)}}.game-intro{position:fixed;inset:0;pointer-events:none;z-index:600;display:grid;place-items:center;background:rgba(5,22,18,.96);color:#fff8e4;animation:game-intro-reveal 1.8s both;contain:strict}.game-intro[data-theme=rose]{background:rgba(34,16,30,.97);color:#fff4ee}.game-intro-content{text-align:center;width:min(90%,920px);padding:24px}.game-intro-kicker{display:block;color:#ffda69;font-size:clamp(16px,2.4vw,27px);font-weight:550;letter-spacing:.045em;margin-bottom:12px}.game-intro[data-theme=rose] .game-intro-kicker{color:#ffd6db}.game-intro-title{display:block;font-size:clamp(34px,7vw,100px);font-weight:650;line-height:1.04;overflow-wrap:anywhere;animation:game-intro-title 1.8s both}@keyframes game-intro-reveal{0%{opacity:0}12%{opacity:1}78%{opacity:1}100%{opacity:0}}@keyframes game-intro-title{0%{transform:translateY(16px);opacity:0}20%,78%{transform:translateY(0);opacity:1}100%{opacity:0}}@media(prefers-reduced-motion:reduce){.game-fx,.game-intro{display:none!important}.game-fx i,.game-intro-title{animation:none!important}}
`;
export function makeGameEffects(doc,win,keyFor){
 let initial=true,previousKey='',previousRoom='',previousPhase='',layer=null,timer=null;
 function clear(){if(timer!==null){win.clearTimeout(timer);timer=null}layer?.remove();layer=null}
 function apply(state,role,room,enabled=true){
  if(!state||!['host','screen','offline'].includes(role)){clear();initial=true;previousKey='';previousRoom=room;previousPhase='';return false}
  const key=keyFor(state,role,room);
  if(initial||previousRoom!==room){clear();initial=false;previousRoom=room;previousKey=key;previousPhase=state.phase;return false}
  const from=previousPhase;previousPhase=state.phase;
  const allowed=enabled&&!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&doc.createElement&&doc.body?.appendChild;
  if(!key){previousKey='';if(state.phase==='board'&&(from==='lobby'||from==='finished')){clear();if(!allowed)return false;const rose=(doc.body.dataset?.theme??doc.documentElement?.dataset?.theme)==='rose';layer=doc.createElement('div');layer.className='game-intro';layer.dataset.theme=rose?'rose':'forest';layer.setAttribute('aria-hidden','true');const content=doc.createElement('div');content.className='game-intro-content';const kicker=doc.createElement('span');kicker.className='game-intro-kicker';kicker.textContent=from==='finished'?'Новый набор · счёт сохранён':'Куранты · Начинаем игру';const title=doc.createElement('strong');title.className='game-intro-title';title.textContent=String(state.packTitle||'Пора играть!');content.appendChild(kicker);content.appendChild(title);layer.appendChild(content);doc.body.appendChild(layer);timer=win.setTimeout(clear,1850);return true}
   if(!(from==='board'&&state.phase==='board'&&layer?.className==='game-intro'&&allowed))clear();return false}
  if(key===previousKey)return false;
  previousKey=key;clear();
  if(!allowed)return false;
  const kind=key.split('|')[1].split(':')[0],finish=kind==='finish',number=finish?64:kind==='bonus'?30:22;
  const rose=(doc.body.dataset?.theme??doc.documentElement?.dataset?.theme)==='rose',colors=rose?['#ffd6db','#e8b3e8','#fff0e4','#f39d9e','#ffe29b']:['#ffda69','#91e8a8','#fff3c8','#f4ac76','#a2ddee'];
  layer=doc.createElement('div');layer.className='game-fx';layer.setAttribute('aria-hidden','true');layer.dataset.kind=kind;
  for(let i=0;i<number;i++){const p=doc.createElement('i'),left=i%2===0,edge=left?Math.random()*22:78+Math.random()*22;for(const [k,v] of Object.entries({'--x':edge+'%','--w':(4+Math.random()*7)+'px','--h':(7+Math.random()*12)+'px','--c':colors[i%colors.length],'--drift':(left?1:-1)*(20+Math.random()*70)+'px','--spin':(Math.random()*680-340)+'deg','--duration':(finish?2.4+Math.random()*1.8:1+Math.random()*.6)+'s','--delay':(finish?Math.random()*.65:Math.random()*.18)+'s'}))p.style.setProperty(k,v);layer.appendChild(p)}
  doc.body.appendChild(layer);timer=win.setTimeout(clear,finish?5000:1850);return true;
 }
 return {apply,clear};
}
