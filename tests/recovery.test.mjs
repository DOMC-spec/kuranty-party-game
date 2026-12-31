import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoomKey} from '../worker/recovery.mjs';
test('host recovery keys parse only the expected randomly assigned room and token format',()=>{
 const token='abc12345'.repeat(8);
 assert.deepEqual(parseRoomKey('  AB2CD3:'+token.toUpperCase()+'\n'),{code:'AB2CD3',token});
 for(const v of [null,undefined,'AB2CD3','AB2CD3:abc','ABICD3:'+token,'AB2CD3:'+token+'x','AB2CD3:'+token+'\n'+token])assert.equal(parseRoomKey(v),null);
});
