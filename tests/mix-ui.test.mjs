import {page} from '../worker/page.mjs';import assert from 'node:assert/strict';import vm from 'node:vm';import test from 'node:test';
test('mixed play is host-only, separate from manual bonus actions and honors solo limitations',()=>{
 const js=page.split('<script>')[1].split('</script>')[0].replace('void boot();','globalThis.test={set(v,m){s=v;mode=m},mixedHint,availableQuestions,nextSeed,board};');const nodes=new Map();
 const document={body:{},getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',addEventListener(){},querySelectorAll(){return []},querySelector(){return null},setAttribute(){}});return nodes.get(id)},querySelector(){return null},addEventListener(){}};
 const context={document,location:{pathname:'/',search:'',origin:'https://test.example',host:'test.example'},URLSearchParams,TextEncoder,localStorage:{getItem(){return ''}},window:{},setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(js,context);const t=context.test;
 const s={phase:'board',isHost:true,players:[{id:'p',name:'A',score:0}],settings:{targetQuestions:0},board:[{title:'T',questions:[{id:'q',points:100,used:false}]}],mixed:{sinceBonus:2,bonusDue:false,nextBonusKind:'closest'}};
 t.set(s,'host');const html=t.board();assert.match(html,/data-act="nextmixed"/);assert.match(html,/data-act="random"/);assert.match(html,/data-act="startmajority" disabled/);assert.match(html,/data-act="startcharades" disabled/);assert.match(t.mixedHint(),/До бонуса: 1 вопрос/);s.mixed.bonusDue=true;assert.match(t.mixedHint(),/Далее: Ближе всех/);s.mixed.nextBonusKind='memory';assert.match(t.mixedHint(),/Далее: Память/);
 for(let i=0;i<100;i++){const n=t.nextSeed();assert.ok(Number.isInteger(n)&&n>=0&&n<=0xffffffff)}
 s.isHost=false;t.set(s,'screen');assert.doesNotMatch(t.board(),/data-act="nextmixed"/);t.set(s,'play');assert.match(t.board(),/Следующий раунд/);
});
