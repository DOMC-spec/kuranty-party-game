import test from 'node:test';
import assert from 'node:assert/strict';
import {PACKS} from '../worker/questions.mjs';
test('all ten built-in packs contain unique stable IDs, five categories and 250 playable questions',()=>{
 assert.equal(PACKS.length,10);
 const ids=new Set(),prompts=new Set(),packs=new Set();let count=0;
 for(const p of PACKS){
  assert.ok(p.id&&!packs.has(p.id));packs.add(p.id);assert.equal(p.categories.length,5);
  for(const category of p.categories){
   assert.ok(category.title);assert.equal(category.questions.length,5);
   assert.deepEqual(category.questions.map(q=>q.points),[100,200,300,400,500]);
   for(const q of category.questions){
    assert.ok(q.id&&!ids.has(q.id),q.id);ids.add(q.id);const normalized=q.question.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g,'е').trim();assert.ok(normalized&&!prompts.has(normalized),q.id);prompts.add(normalized);
    assert.ok(q.question.length<=420,q.id);assert.ok(Array.isArray(q.answers)&&q.answers.length>0&&q.answers.every(a=>typeof a==='string'&&a.trim()),q.id);assert.ok(q.explanation?.trim(),q.id);count++;
   }
  }
 }
 assert.equal(count,250);
});
