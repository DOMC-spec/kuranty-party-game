export function parseCustomDraft(raw){
  if(typeof raw!=='string'||new TextEncoder().encode(raw).byteLength>16000)throw Error('Файл черновика слишком большой.');
  let p;try{p=JSON.parse(raw)}catch{throw Error('Не удалось прочитать файл черновика JSON.')}
  if(!p||p.format!=='kuranty-custom-pack'||p.version!==1||typeof p.title!=='string'||typeof p.lines!=='string'||[...p.title].length>48||new TextEncoder().encode(p.lines).byteLength>6000)throw Error('Файл не является подходящим черновиком «Курантов».');
  return {title:p.title,lines:p.lines};
}
export function serializeCustomDraft(title,lines){
  if(typeof title!=='string'||typeof lines!=='string'||[...title].length>48||new TextEncoder().encode(lines).byteLength>6000)throw Error('Сократите черновик до 6000 байт и названия до 48 символов.');
  return JSON.stringify({format:'kuranty-custom-pack',version:1,title,lines},null,2);
}
