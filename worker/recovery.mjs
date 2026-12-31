export function parseRoomKey(value){
  if(typeof value!=='string')return null;
  const m=value.trim().match(/^([A-HJ-NP-Z2-9]{6}):([a-f0-9]{64})$/i);
  return m?{code:m[1].toUpperCase(),token:m[2].toLowerCase()}:null;
}
