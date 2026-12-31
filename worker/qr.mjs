// Fixed version 5, byte mode, error correction L, standard mask 0.
// No service calls: guest URLs stay inside the Worker.
const N = 37, DATA = 108, EC = 26;
function mul(a, b) {
  let n = 0;
  while (b) { if (b & 1) n ^= a; b >>>= 1; a = (a << 1) ^ ((a & 128) ? 0x11d : 0); }
  return n;
}
function encode(text) {
  const input = new TextEncoder().encode(text);
  if (input.length > 106) throw new RangeError('QR version 5-L holds at most 106 bytes');
  const bytes = new Uint8Array(DATA + EC);
  let p = 0;
  const put = (n, length) => {
    for (let b = length - 1; b >= 0; b--, p++) bytes[p >>> 3] |= (n >>> b & 1) << (7 - (p & 7));
  };
  put(4, 4); put(input.length, 8);
  for (const n of input) put(n, 8);
  put(0, 4);
  for (let k = p / 8, i = 0; k < DATA; k++, i++) bytes[k] = i & 1 ? 17 : 236;
  let gen = [1], alpha = 1;
  for (let i = 0; i < EC; i++) {
    const next = new Uint8Array(gen.length + 1);
    for (let j = 0; j < gen.length; j++) { next[j] ^= gen[j]; next[j+1] ^= mul(gen[j], alpha); }
    gen = next; alpha = mul(alpha, 2);
  }
  const remainder = bytes.slice();
  for (let i = 0; i < DATA; i++) {
    const c = remainder[i];
    for (let j = 0; j < gen.length; j++) remainder[i+j] ^= mul(c, gen[j]);
  }
  bytes.set(remainder.subarray(DATA), DATA);
  return bytes;
}
export function qrSvg(text) {
  const bytes = encode(text);
  const a = Array.from({length: N}, () => new Array(N).fill(null));
  const set = (x, y, bit) => { if (x >= 0 && x < N && y >= 0 && y < N) a[y][x] = !!bit; };
  for (let i = 0; i < N; i++) { set(6, i, !(i & 1)); set(i, 6, !(i & 1)); }
  for (const [cx,cy] of [[3,3],[N-4,3],[3,N-4]]) {
    for (let y=-4; y<=4; y++) for (let x=-4; x<=4; x++) {
      const r = Math.max(Math.abs(x), Math.abs(y)); set(cx+x, cy+y, r !== 2 && r !== 4);
    }
  }
  for (let y=-2; y<=2; y++) for (let x=-2; x<=2; x++) set(30+x, 30+y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  // Format word for L and mask 0, after BCH and XOR masking.
  const fb = i => (0x77c4 >>> i) & 1;
  for (let i=0; i<=5; i++) set(8, i, fb(i));
  set(8,7,fb(6)); set(8,8,fb(7)); set(7,8,fb(8));
  for (let i=9; i<15; i++) set(14-i,8,fb(i));
  for (let i=0; i<8; i++) set(N-1-i,8,fb(i));
  for (let i=8; i<15; i++) set(8,N-15+i,fb(i));
  set(8,N-8,1);
  let bit = 0, up = true;
  for (let c=N-1; c>0; c-=2) {
    if (c === 6) c--;
    for (let step=0; step<N; step++) {
      const y = up ? N-1-step : step;
      for (let x=c; x>=c-1; x--) if (a[y][x] === null) {
        const d = ((bytes[bit >>> 3] || 0) >>> (7-(bit & 7))) & 1; bit++;
        set(x,y,d ^ (1-((x+y) & 1)));
      }
    }
    up = !up;
  }
  let path = '';
  for (let y=0; y<N; y++) for (let x=0; x<N; x++) if (a[y][x]) path += 'M'+x+','+y+'h1v1h-1z';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="270" height="270" viewBox="-4 -4 45 45" shape-rendering="crispEdges" role="img" aria-label="QR-код для входа в игру"><rect x="-4" y="-4" width="45" height="45" fill="white"/><path fill="black" d="'+path+'"/></svg>';
}
