import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { qrSvg } from '../worker/qr.mjs';
test('join QR matches independent ReportLab 5-L byte-mode mask-0 matrix', () => {
  const img = qrSvg('https://kuranty-night-quiz.katgr477480.chatgpt.site/play?code=ABC123');
  assert.match(img, /viewBox="-4 -4 45 45"/);
  const a = Array(37*37).fill('0');
  for (const [,x,y] of img.matchAll(/M(\d+),(\d+)h1v1h-1z/g)) a[37*(+y)+(+x)] = '1';
  assert.equal(createHash('sha256').update(a.join('')).digest('hex'),
    '438fd548396726eb62bf8b6bff517bf055d0ddc1266fe77ffa5f88fb6eb27828');
});
test('byte capacity is enforced before encoding', () => {
  assert.doesNotThrow(() => qrSvg('Ж'.repeat(53)));
  assert.throws(() => qrSvg('Ж'.repeat(53)+'A'), RangeError);
});
