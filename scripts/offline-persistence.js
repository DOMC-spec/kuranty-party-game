// Embedded after the domain engine. Browser-only, no network requests.
const SAVE_KEY='kuranty-offline-save-v1',SAVE_FORMAT='kuranty-offline',MAX_SAVE=150000;
const ownObj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const plainString=(s,max)=>typeof s==='string'&&s.length<=max;
const safeInt=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function saveAssert(ok){if(!ok)throw new Error('Файл сохранения повреждён или несовместим с этой версией.')}
function makeSnapshot(now=Date.now()){return {format:SAVE_FORMAT,version:1,savedAt:now,timed,nextId,customDraft:{...customDraft},game:g}}
function parseSnapshot(raw,now=Date.now()){
 saveAssert(typeof raw==='string'&&raw.length<=MAX_SAVE);let x;try{x=JSON.parse(raw)}catch{saveAssert(false)}
 saveAssert(ownObj(x)&&x.format===SAVE_FORMAT&&x.version===1&&safeInt(x.savedAt)&&typeof x.timed==='boolean'&&safeInt(x.nextId));
 const a=x.game;saveAssert(ownObj(a)&&a.hostToken===host&&typeof a.packId==='string'&&['lobby','board','question','answering','judging','revealed','mini','finished','intermission'].includes(a.phase)&&safeInt(a.round));
 const n=newGame(PACKS[0].id,host);
 if(a.customPack!==undefined){
  const c=a.customPack;saveAssert(safeInt(a.customPackSerial,1)&&ownObj(c)&&c.id==='custom'&&plainString(c.title,48)&&Array.isArray(c.categories)&&c.categories.length>=1&&c.categories.length<=5);
  const rows=[];
  for(const category of c.categories){saveAssert(ownObj(category)&&plainString(category.title,40)&&Array.isArray(category.questions)&&category.questions.length>=1&&category.questions.length<=5);
    for(const q of category.questions){saveAssert(ownObj(q)&&plainString(q.question,260)&&Array.isArray(q.answers)&&q.answers.length>=1&&q.answers.length<=8&&q.answers.every(v=>plainString(v,100))&&plainString(q.explanation,240));rows.push([category.title,q.question,q.answers.join(';'),q.explanation].join(' | '))}
  }
  n.customPack=buildCustomPack(c.title,rows.join('\n'),a.customPackSerial);n.customPackSerial=a.customPackSerial;
  saveAssert(JSON.stringify(n.customPack)===JSON.stringify(c));
 }
 n.packId=a.packId;n.phase=a.phase;n.round=a.round;
 // Older reserves predate question instances. The historical round is a safe seed.
 saveAssert(a.questionSerial===undefined||safeInt(a.questionSerial,a.round));
 n.questionSerial=a.questionSerial??a.round;
 const p=packById(n.packId,n);saveAssert(Array.isArray(a.players)&&a.players.length<=20);
 for(const u of a.players){
  saveAssert(ownObj(u)&&/^p[1-9][0-9]{0,9}$/.test(u.id)&&u.token==='token-'+u.id&&plainString(u.name,48)&&safeInt(u.score,-Number.MAX_SAFE_INTEGER)&&['correct','wrong','buzzes'].every(k=>safeInt(u[k])));
  joinGame({...n,phase:'lobby'},u.name,u.token,u.id);
  Object.assign(n.players[n.players.length-1],{score:u.score,correct:u.correct,wrong:u.wrong,buzzes:u.buzzes});
 }
 saveAssert(a.phase==='lobby'||n.players.length>0);
 const playerId=id=>n.players.some(u=>u.id===id);
 const validIds=(ids,valid)=>Array.isArray(ids)&&ids.every(id=>typeof id==='string'&&valid(id))&&new Set(ids).size===ids.length;
 saveAssert(validIds(a.used,id=>p.byId.has(id))&&validIds(a.excluded,playerId));
 n.used=[...a.used];n.excluded=[...a.excluded];
 // Mixed-mode scheduling did not exist in older reserves.
 saveAssert(a.lastBonusAt===undefined||safeInt(a.lastBonusAt,0,n.used.length));
 saveAssert(a.mixCursor===undefined||safeInt(a.mixCursor,0,4));
 n.lastBonusAt=a.lastBonusAt??0;n.mixCursor=a.mixCursor??0;
 saveAssert(a.toastIndex===undefined||safeInt(a.toastIndex,0,11));n.toastIndex=a.toastIndex??0;
 for(const [key,kind] of [['miniUsed','closest'],['blitzUsed','blitz'],['majorityUsed','majority']]){
  saveAssert(validIds(a[key],id=>miniBank(kind).some(q=>q.id===id)));n[key]=[...a[key]];
 }
 // Older backups genuinely predate charades history; missing means no rounds yet.
 const charadesUsed=a.charadesUsed??[];
 saveAssert(validIds(charadesUsed,id=>miniBank('charades').some(q=>q.id===id)));
 n.charadesUsed=[...charadesUsed];
 const tiebreakUsed=a.tiebreakUsed===undefined?[]:a.tiebreakUsed;
 saveAssert(validIds(tiebreakUsed,id=>miniBank('tiebreak').some(q=>q.id===id)));n.tiebreakUsed=[...tiebreakUsed];
 const memoryUsed=a.memoryUsed??[];saveAssert(validIds(memoryUsed,id=>miniBank('memory').some(q=>q.id===id)));n.memoryUsed=[...memoryUsed];
 saveAssert(a.charadesLastActorId===undefined||a.charadesLastActorId===null||typeof a.charadesLastActorId==='string'&&/^p[1-9][0-9]{0,9}$/.test(a.charadesLastActorId));
 n.charadesLastActorId=a.charadesLastActorId??null;
 saveAssert(safeInt(a.miniCounter));n.miniCounter=a.miniCounter;
 const s=a.settings;saveAssert(ownObj(s)&&safeInt(s.seconds,5,120)&&typeof s.penalty==='boolean'&&typeof s.voice==='boolean'&&[0,5,10,15,20,25].includes(s.targetQuestions));
 saveAssert(s.theme===undefined||['forest','rose'].includes(s.theme));
 n.settings={seconds:s.seconds,penalty:s.penalty,voice:s.voice,targetQuestions:s.targetQuestions,theme:s.theme??'forest'};
 saveAssert(a.questionId===null||p.byId.has(a.questionId));n.questionId=a.questionId;
 saveAssert(a.answererId===null||playerId(a.answererId));n.answererId=a.answererId;
 saveAssert(plainString(a.answerText,500));n.answerText=a.answerText;
 const regular=['question','answering','judging','revealed'].includes(a.phase);
 saveAssert(regular===!!a.questionId);saveAssert(!['answering','judging'].includes(a.phase)||!!a.answererId);
 if(a.phase==='revealed'){
   const r=a.result;saveAssert(ownObj(r)&&[true,false,null].includes(r.correct)&&(r.playerId===null||playerId(r.playerId))&&safeInt(r.points,-500,500)&&typeof r.canReopen==='boolean'&&plainString(r.comment,500)&&plainString(r.answer,500)&&plainString(r.explanation,1000));n.result={correct:r.correct,playerId:r.playerId,points:r.points,canReopen:r.canReopen,comment:r.comment,answer:r.answer,explanation:r.explanation};
 }else saveAssert(a.result===null);
 if(a.phase==='mini'){
   const m=a.mini;saveAssert(ownObj(m)&&['closest','blitz','majority','charades','tiebreak','memory'].includes(m.kind)&&miniBank(m.kind).some(q=>q.id===m.questionId)&&m.id===m.questionId+'-'+a.miniCounter&&typeof m.revealed==='boolean'&&Array.isArray(m.guesses)&&m.guesses.length<=n.players.length);
   const unique=new Set();
   n.mini={id:m.id,kind:m.kind,questionId:m.questionId,deadline:m.deadline,guesses:m.guesses.map(r=>{
    saveAssert(ownObj(r)&&playerId(r.playerId)&&!unique.has(r.playerId));
    saveAssert((m.kind==='closest'||m.kind==='tiebreak')?(typeof r.value==='number'&&Number.isFinite(r.value)&&Math.abs(r.value)<=1e9&&Number(r.value.toFixed(3))===r.value):safeInt(r.value,0,3));
    unique.add(r.playerId);return {playerId:r.playerId,value:r.value};
   }),revealed:false,results:null};
   if(m.kind==='charades'){
      saveAssert(n.players.length>=2&&playerId(m.actorId)&&m.guesses.length===0&&n.charadesUsed.includes(m.questionId)&&n.charadesLastActorId===m.actorId);
      n.mini.actorId=m.actorId;
      if(m.revealed){
        saveAssert(m.winnerId===null||playerId(m.winnerId)&&m.winnerId!==m.actorId);
        const shadow={...n,players:n.players.map(u=>({...u}))};
        revealCharades(shadow,n.mini,m.winnerId===null?null:shadow.players.find(p=>p.id===m.winnerId));
      }else saveAssert(m.winnerId===undefined||m.winnerId===null);
   }else if(m.kind==='memory'){
      saveAssert(['memorize','answer'].includes(m.memoryPhase)&&n.memoryUsed.includes(m.questionId));
      saveAssert(m.memoryPhase!=='memorize'||(!m.revealed&&m.guesses.length===0));n.mini.memoryPhase=m.memoryPhase;
      if(m.revealed){const shadow={...n,players:n.players.map(u=>({...u}))};revealMini(shadow,n.mini)}
   }else if(m.kind==='tiebreak'){
      saveAssert(m.returnPhase==='finished'&&validIds(m.eligibleIds,playerId)&&m.eligibleIds.length>=2&&n.tiebreakUsed.includes(m.questionId));
      saveAssert(n.mini.guesses.every(r=>m.eligibleIds.includes(r.playerId)));
      n.mini.eligibleIds=[...m.eligibleIds];n.mini.returnPhase='finished';
      if(m.revealed){const shadow={...n,players:n.players.map(u=>({...u}))};revealMini(shadow,n.mini)}
      const winners=new Set((n.mini.results??[]).filter(r=>r.won).map(r=>r.playerId));
      const before=n.players.map(p=>({id:p.id,score:p.score-(winners.has(p.id)?100:0)})),best=Math.max(...before.map(p=>p.score));
      const leaders=before.filter(p=>p.score===best).map(p=>p.id);saveAssert(leaders.length===m.eligibleIds.length&&leaders.every(id=>m.eligibleIds.includes(id)));
   }else if(m.revealed){const shadow={...n,players:n.players.map(u=>({...u}))};revealMini(shadow,n.mini)}
 }else saveAssert(a.mini===null);
 const active=['question','answering','mini'].includes(a.phase)&&!(n.mini?.revealed);
 const remainMax=n.mini?.kind==='memory'?(n.mini.memoryPhase==='memorize'?12000:20000):n.mini?.kind==='charades'?45000:n.mini?.kind==='tiebreak'?30000:x.timed?120000:Number.MAX_SAFE_INTEGER;
 saveAssert(a.deadline===null||safeInt(a.deadline));saveAssert(a.pausedRemainingMs===null||safeInt(a.pausedRemainingMs,1,remainMax));
 saveAssert(active||a.deadline===null&&a.pausedRemainingMs===null);saveAssert(!(a.deadline!==null&&a.pausedRemainingMs!==null));
 if(a.phase==='mini')saveAssert(a.mini.deadline===a.deadline);
 n.deadline=a.deadline;n.pausedRemainingMs=a.pausedRemainingMs;
 if(active&&a.deadline!==null){
   const remaining=a.deadline-x.savedAt;
   if(remaining>0){saveAssert(remaining<=remainMax);n.deadline=null;n.pausedRemainingMs=remaining}
   else n.deadline=Math.max(0,now-1);
 }
 if(n.mini)n.mini.deadline=n.deadline;
 const d=x.customDraft;saveAssert(ownObj(d)&&plainString(d.title,100)&&plainString(d.lines,12000));
 const maxId=Math.max(0,...n.players.map(u=>Number(u.id.slice(1))));
 saveAssert(x.nextId>=maxId);
 viewGame(n,host);
 return {g:n,timed:x.timed,nextId:x.nextId,customDraft:{title:d.title,lines:d.lines}};
}
function storageStatus(message){const el=$('#save-status');if(el&&el.textContent!==message)el.textContent=message}
function persist(now=Date.now()){
 try{const raw=JSON.stringify(makeSnapshot(now));if(raw.length>MAX_SAVE)throw Error();localStorage.setItem(SAVE_KEY,raw);storageStatus('Сохранено в этом браузере');return true}
 catch{storageStatus('Автосохранение недоступно — скачайте резервную копию JSON.');return false}
}
function adoptSnapshot(snapshot){closeSecret(false);({g,timed,nextId,customDraft}=snapshot)}
function restoreLocal(){
 try{const raw=localStorage.getItem(SAVE_KEY);if(!raw){storageStatus('Новая локальная партия');return false}adoptSnapshot(parseSnapshot(raw));storageStatus('Партия восстановлена');return true}
 catch{storageStatus('Не удалось восстановить сохранение. Можно загрузить резервный JSON.');return false}
}
function downloadSnapshot(){
 const raw=JSON.stringify(makeSnapshot(),null,2);
 const url=URL.createObjectURL(new Blob([raw],{type:'application/json;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download='kuranty-backup-'+new Date().toISOString().slice(0,10)+'.json';a.style.display='none';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
async function importSnapshot(file){
 if(!file)return false;
 try{saveAssert(file.size<=MAX_SAVE*4);const snapshot=parseSnapshot(await file.text());if(!confirm('Заменить текущую партию и локальное сохранение данными из файла?'))return false;adoptSnapshot(snapshot);render();persist();tell('Партия восстановлена из резервной копии.');return true}
 catch(e){tell(e.message||'Не удалось открыть резервную копию.');return false}
}
