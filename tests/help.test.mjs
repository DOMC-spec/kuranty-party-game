import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.mjs';
test('the host help page is reachable without a room or DB and describes all five bonus games', async()=>{
 const r=await worker.fetch(new Request('https://game.test/help'),{});
 assert.equal(r.status,200);const h=await r.text();
 for(const x of ['Ближе всех','Блиц','Совпадение','Крокодил','Память','Пауза для тоста','Часы до полуночи','Открыть игру'])assert.ok(h.includes(x));
 assert.doesNotMatch(h,/(src|href)=["']https?:/);
});
