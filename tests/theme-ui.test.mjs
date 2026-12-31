import {page} from '../worker/page.mjs';import assert from 'node:assert/strict';import vm from 'node:vm';import test from 'node:test';
test('room theme defaults forest, synchronizes rose for all roles, and uses accessible colors',()=>{
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},roomTheme,syncTheme,settings};');const nodes=new Map(),attrs={},meta={};
 const document={body:{setAttribute(k,v){attrs[k]=v}},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(sel){return sel==='meta[name="theme-color"]'?{setAttribute(k,v){meta[k]=v}}:null},addEventListener(){}};
 const context={document,location:{pathname:'/',search:'',origin:'https://test.example',host:'test.example'},URLSearchParams,TextEncoder,localStorage:{getItem(){return ''}},window:{},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;const s={phase:'board',isHost:true,players:[],board:[],settings:{seconds:30,theme:'rose'}};t.set(s,'host');
 assert.match(t.settings(),/Розовый бархат/);assert.match(t.settings(),/value="rose" selected/);
 for(const role of ['host','play','screen']){t.set(s,role);t.syncTheme();assert.equal(attrs['data-theme'],'rose');assert.equal(meta.content,'#2b1523')}
 delete s.settings.theme;t.syncTheme();assert.equal(attrs['data-theme'],'forest');assert.equal(meta.content,'#092e25');assert.match(page,/body\[data-theme=rose\]/);assert.match(page,/\.tile\{background:#824460/);
 const luminance=hex=>{const c=hex.match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722};
 for(const [a,b] of [['fff4ee','2b1523'],['d9b8cb','5c3150'],['ffd6db','824460'],['2b1523','ffd6db']]){const x=luminance(a),y=luminance(b);assert.ok((Math.max(x,y)+.05)/(Math.min(x,y)+.05)>=4.5)}
});
