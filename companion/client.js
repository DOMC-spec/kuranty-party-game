const token=document.querySelector('meta[name=session]').content;
const status=document.getElementById('status'),result=document.getElementById('result');
async function health(){try{const r=await fetch('/health');const d=await r.json();status.textContent=d.status+' · '+d.model+' · запросов осталось: '+d.remaining;}catch{status.textContent='Codex недоступен'}}
for(const form of document.querySelectorAll('form'))form.addEventListener('submit',async e=>{e.preventDefault();result.textContent='Ожидаем ответ…';try{const r=await fetch('/'+form.id,{method:'POST',headers:{'Content-Type':'application/json','X-Session':token},body:JSON.stringify(Object.fromEntries(new FormData(form)))});const d=await r.json();result.textContent=r.ok?[d.verdict,d.text].filter(Boolean).join(': '):'Запрос не выполнен: '+d.error;}catch{result.textContent='Нет связи.'}health()});
document.getElementById('cancel').onclick=()=>fetch('/cancel',{method:'POST',headers:{'X-Session':token}});health();
