export function resultsCsv(players) {
  // Semicolons suit Russian/European Excel; BOM preserves Cyrillic.
  const textCell=value=>{
    let s=String(value??'');
    if(/^\s*[=+\-@\t\r\n]/u.test(s))s="'"+s;
    return '"'+s.replace(/"/g,'""')+'"';
  };
  const n=value=>Number.isSafeInteger(value)?String(value):'0';
  const sorted=(Array.isArray(players)?[...players]:[]).sort((a,b)=>(b.score??0)-(a.score??0)||String(a.name).localeCompare(String(b.name),'ru'));
  const out=['Место;Игрок;Очки;Верно;Ошибки;Нажатия'];
  let rank=0,previous=null;
  sorted.forEach((p,i)=>{
    const score=Number.isSafeInteger(p.score)?p.score:0;
    if(i===0||score!==previous)rank=i+1;
    previous=score;
    out.push([rank,textCell(p.name),n(score),n(p.correct),n(p.wrong),n(p.buzzes)].join(';'));
  });
  return '\uFEFF'+out.join('\r\n')+'\r\n';
}
export function downloadResults(players,resultsCsv) {
  const csv=resultsCsv(players),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
  a.href=url;a.download='kuranty-results-'+new Date().toISOString().slice(0,10)+'.csv';a.style.display='none';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
