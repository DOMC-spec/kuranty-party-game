// Device-local timing. No host token or server mutation; this is only an optional presentation view.
export function tvMidnightWindow(now){
 const d=new Date(now), y=d.getFullYear(), midnight=d.getMonth()===0&&d.getDate()===1&&d.getHours()===0&&d.getMinutes()===0?new Date(y,0,1).getTime():new Date(y+1,0,1).getTime();
 return now>=midnight-10000&&now<midnight+45000;
}
export const tvAutoCss=`
#tvAutoButton{display:none}.screen-room #tvAutoButton{display:inline-flex}#tvAutoOverlay[hidden]{display:none!important}.tv-auto-overlay{position:fixed;inset:0;z-index:1100;display:flex;flex-direction:column;background:var(--bg);color:var(--ink)}.tv-auto-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:10px clamp(12px,3vw,34px);border-bottom:1px solid var(--rule);background:var(--surface)}.tv-auto-head p{font-size:clamp(14px,1.3vw,19px);color:var(--muted);max-width:65ch}.tv-auto-head strong{display:block;color:var(--ink);font-size:clamp(16px,1.6vw,23px)}.tv-auto-head .actions{gap:7px}.tv-auto-head button{min-height:44px;font-size:15px}.tv-auto-overlay iframe{width:100%;flex:1;min-height:0;border:0;background:var(--bg)}.tv-auto-active{overflow:hidden}.tv-auto-head .primary{white-space:nowrap}.tv-auto-head[data-showing=true] #tvAutoArm,.tv-auto-head[data-showing=true] #tvAutoTest{display:none}.tv-auto-head[data-showing=true] .tv-auto-setup-copy{display:none}.tv-auto-head[data-showing=true] .tv-auto-playing-copy{display:block}.tv-auto-playing-copy{display:none}#tvAutoOverlay[data-frame-ready=true] .tv-auto-head[data-showing=true]{display:none}@media(max-width:720px){.tv-auto-head{padding:8px}.tv-auto-head button{min-height:40px;padding:7px 10px}.tv-auto-head .actions{width:100%}}
`;
export const tvAutoMarkup='<section class="tv-auto-overlay" id="tvAutoOverlay" role="dialog" aria-modal="true" aria-label="Автопоказ новогоднего шоу" hidden><div class="tv-auto-head" id="tvAutoHead"><div class="tv-auto-setup-copy"><strong>Автопоказ на этом телевизоре</strong><p>Включите звук на часах ниже, если хотите бой курантов. Сверните шоу до 23:59:50. Оставьте вкладку открытой, а устройство включённым. Саму игру лучше заранее поставить на паузу у ведущего.</p></div><div class="tv-auto-playing-copy"><strong>Новогоднее шоу</strong><p>Текущая комната и очки сохранены. Вернуться можно в любое время.</p></div><div class="actions"><button type="button" class="primary" id="tvAutoArm">Свернуть до полуночи</button><button type="button" id="tvAutoTest">Проверить автопоказ</button><button type="button" id="tvAutoClose">Вернуться к игре</button></div></div><iframe id="tvAutoFrame" title="Новогоднее шоу" allow="fullscreen" allowfullscreen></iframe></section>';
export function makeTvAuto(doc,win,clockWindow,origin){
 const get=id=>doc.getElementById(id);
 let armed=false,showing=false,showingRehearsal=false,frameReady=false,practiceAt=null,room='',theme='forest',enabled=false,ready=false,focus=null;
 function parts(){return {button:get('tvAutoButton'),overlay:get('tvAutoOverlay'),head:get('tvAutoHead'),frame:get('tvAutoFrame')}}
 function visible(value){
  const {overlay,head}=parts();if(!overlay)return;overlay.hidden=!value;
  const shell=doc.querySelector?.('.shell');if(shell&&'inert' in shell)shell.inert=value;
  doc.documentElement?.classList?.toggle('tv-auto-active',value);if(head)head.dataset.showing=String(showing);overlay.dataset.frameReady=String(frameReady);
  if(!value)focus?.focus?.({preventScroll:true});
 }
 function button(){const b=get('tvAutoButton');if(!b)return;b.textContent=armed?'Автошоу: вкл.':'Автошоу: выкл.';b.setAttribute('aria-pressed',String(armed));b.title=armed?'Шоу подготовлено в этой вкладке':'Подготовить автошоу к 23:59:50'}
 function data(type,extra={}){const fr=parts().frame;try{fr?.contentWindow?.postMessage({type,...extra},origin)}catch{}}
 function focusShow(){if(frameReady){parts().frame?.focus?.();data('kuranty:midnight-focus')}else get('tvAutoClose')?.focus?.()}
 function close(){const {frame}=parts();armed=false;showing=false;showingRehearsal=false;ready=false;frameReady=false;practiceAt=null;visible(false);if(frame)frame.removeAttribute('src');button()}
 function setScreen(role,code,newTheme){
  const actual=role==='screen'&&!!code;
  if((room!==code||!actual)&& (armed||showing||ready))close();
  enabled=actual;room=actual?code:'';const t=newTheme==='rose'?'rose':'forest';
  if(t!==theme){theme=t;if(ready)data('kuranty:midnight-theme',{theme})}
  button();
 }
 function open(){if(!enabled)return false;const {frame}=parts();if(!frame)return false;focus=doc.activeElement??get('tvAutoButton');if(!ready){const params=new URLSearchParams({theme,return:'screen',code:room,embedded:'1'});frame.src='/midnight?'+params;ready=true}showing=false;visible(true);get('tvAutoArm')?.focus?.();return true}
 function arm(practice=false,now=Date.now()){if(!enabled||!ready)return false;armed=true;showing=false;showingRehearsal=false;practiceAt=practice?now+5000:null;data('kuranty:midnight-reset');visible(false);button();return true}
 function check(now=Date.now()){
  if(!armed||!enabled||showing)return false;
  const rehearsal=practiceAt!==null;if(rehearsal?now<practiceAt:!clockWindow(now))return false;
  showing=true;showingRehearsal=rehearsal;armed=false;practiceAt=null;visible(true);button();
  if(rehearsal)data('kuranty:midnight-preview');else data('kuranty:midnight-reset');
  focusShow();return true;
 }
 function receive(e){const fr=parts().frame;if(!ready||e.origin!==origin||!fr?.contentWindow||e.source!==fr.contentWindow)return;if(e.data?.type==='kuranty:midnight-close')close();else if(e.data?.type==='kuranty:midnight-ready'){frameReady=true;parts().overlay.dataset.frameReady='true';if(showing)focusShow()}}
 get('tvAutoButton')?.addEventListener('click',()=>{if(armed){close();return}open()});
 get('tvAutoFrame')?.addEventListener('load',()=>{if(!ready)return;data('kuranty:midnight-theme',{theme});if(showingRehearsal)data('kuranty:midnight-preview');else if(armed||showing)data('kuranty:midnight-reset')});
 get('tvAutoClose')?.addEventListener('click',close);get('tvAutoArm')?.addEventListener('click',()=>arm());get('tvAutoTest')?.addEventListener('click',()=>arm(true));
 win.addEventListener?.('message',receive);doc.addEventListener?.('visibilitychange',()=>{if(!doc.hidden)check()});
 win.addEventListener?.('keydown',e=>{if(e.key==='Escape'&&(showing||(!parts().overlay?.hidden&&ready))){e.preventDefault();close()}});
 return {setScreen,check,close,open,arm,receive};
}
