import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const page=read('./src/pages/inventory-page.tsx');
test('inventory registers desktop, mobile and detail routes',()=>{
  assert.match(read('./src/app.tsx'),/path="inventory"/);
  assert.match(read('./src/app.tsx'),/path="inventory\/:recordId"/);
  assert.match(read('./src/components/app-shell.tsx'),/to: '\/inventory'/);
  assert.match(read('./src/pages/more-page.tsx'),/to: '\/inventory'/);
});
test('inventory uses shared query and existing versioned record transport',()=>{
  assert.match(page,/queryModelRecords<Row>/);
  assert.match(page,/op:'contains'/);
  assert.match(page,/relation\('thingRef'/);
  assert.match(page,/version:draft.row.version/);
  assert.match(page,/subject:\{kind:'record',modelKey:'managed_thing'/);
});
test('encrypted values are excluded from draft field definitions',()=>{
  assert.doesNotMatch(page,/key:\s*['"](password|credentialNumber|documents)['"]/);
  assert.match(page,/不会以明文保存/);
});
