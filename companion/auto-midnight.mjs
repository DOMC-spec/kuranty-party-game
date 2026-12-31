// Device-local New Year show, original non-musical bell sound. No external files.
export function midnightWindow(now){
 const d=new Date(now), y=d.getFullYear(), prior=new Date(y,0,1).getTime(), next=new Date(y+1,0,1).getTime();
 const at=now<prior+45000?prior:next;
 return now>=at-10000&&now<at+45000?{at,start:at-10000,end:at+45000}:null;
}
export function chimeWave(){
 const sr=22050,n=Math.floor(sr*14),buf=Buffer.alloc(44+n*2);buf.write('RIFF',0);buf.writeUInt32LE(36+n*2,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);buf.writeUInt32LE(sr,24);buf.writeUInt32LE(sr*2,28);buf.writeUInt16LE(2,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++){let t=i/sr,v=0;for(let strike=0;strike<12;strike++){const k=t-strike;if(k<0||k>3)continue;const env=Math.min(1,k/.012)*Math.exp(-k*2.7);v+=env*(.48*Math.sin(2*Math.PI*180*k)+.20*Math.sin(2*Math.PI*426*k)+.09*Math.sin(2*Math.PI*711*k)+.06*Math.sin(2*Math.PI*1013*k))}buf.writeInt16LE(Math.round(Math.max(-.95,Math.min(.95,v*.7))*32767),44+i*2)}
 return buf;
}
