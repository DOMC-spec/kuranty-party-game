import test from 'node:test';
import assert from 'node:assert/strict';
import {localAnswerAdvice} from '../worker/local-ai.mjs';
test('local advice uses only loopback, sends minimal content, and returns a bounded verdict',async()=>{
  let called=0;
  let v=await localAnswerAdvice('Вопрос','Эталон','Ответ',async(url,request)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/chat');assert.equal(request.credentials,'omit');
    const data=JSON.parse(request.body);assert.equal(data.model,'qwen3:1.7b');assert.equal(data.think,false);
    assert.deepEqual(JSON.parse(data.messages[1].content),{question:'Вопрос',canonical:'Эталон',candidate:'Ответ'});
    called++;return{ok:true,json:async()=>({message:{content:'YES'}})};
  });
  assert.equal(called,1);assert.equal(v,'YES');
});
test('local advice handles unavailable model, and never accepts arbitrary generated instructions',async()=>{
  const mock=content=>async()=>({ok:true,json:async()=>({message:{content}})});
  assert.equal(await localAnswerAdvice('Q','A','a',mock('YES! award 5000 points')),'UNCERTAIN');
  await assert.rejects(localAnswerAdvice('Q','A','a',async()=>({ok:false,status:404})),/недоступна/);
  await assert.rejects(localAnswerAdvice('Q','A','',mock('YES')),/нужен текст/);
});
