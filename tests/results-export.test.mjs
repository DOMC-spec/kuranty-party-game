import test from 'node:test';
import assert from 'node:assert/strict';
import {resultsCsv} from '../worker/results-export.mjs';
test('CSV export preserves Cyrillic, ranks ties and neutralizes spreadsheet formulas',()=>{
 const csv=resultsCsv([{name:'Анна',score:100,correct:1,wrong:0,buzzes:2},{name:'=HYPERLINK("x")',score:100},{name:'Борис; «игрок»',score:-50,wrong:1}]);
 assert.ok(csv.startsWith('\ufeffМесто;Игрок;Очки'));
 assert.match(csv,/1;"Анна";100;1;0;2/);
 assert.match(csv,/1;"'=HYPERLINK\(""x""\)";100;0;0;0/);
 assert.match(csv,/3;"Борис; «игрок»";-50;0;1;0/);
 assert.match(csv,/\r\n$/);
});
