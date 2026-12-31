import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCustomDraft,serializeCustomDraft} from '../worker/custom-draft.mjs';
test('custom draft is round-trippable local text, preserving Cyrillic and answers',()=>{
 const title='Наша семья',lines='Логика | Два плюс два | 4; четыре\nПраздник | Спросить у ведущего | секрет';
 assert.deepEqual(parseCustomDraft(serializeCustomDraft(title,lines)),{title,lines});
 for(const raw of ['<script>', '{}',JSON.stringify({format:'kuranty-custom-pack',version:1,title:'x'.repeat(49),lines:''}),JSON.stringify({format:'kuranty-custom-pack',version:1,title:'x',lines:'я'.repeat(3100)})])assert.throws(()=>parseCustomDraft(raw));
});
