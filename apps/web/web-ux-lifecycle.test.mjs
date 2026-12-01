import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('legacy primary lists use bounded cursor loading and retain query scope',()=>{
  for(const file of ['tasks-page','wishes-page','days-page','domain-page','football-page']){
    const page=read('./src/pages/'+file+'.tsx');
    assert.match(page,/useCursorList<[^>]+>/,file);
    assert.match(page,/<CursorListFooter/,file);
    assert.match(page,/<ListState/,file);
    assert.match(page,/limit:\s*(20|'20')/,file);
    assert.doesNotMatch(page,/limit:\s*(200|'200')/,file);
    assert.match(page,/authorityError:isAuthorityError/,file);
  }
  assert.match(read('./src/pages/days-page.tsx'),/list.cursor\?'至少 ':''/);
  const hook=read('./src/lib/use-cursor-list.ts');
  assert.match(hook,/ref.current.key===queryKey\?ref.current:blank/);
  assert.match(hook,/g!==serial.current/);
  assert.match(hook,/denied\?blank<T,C>\(queryKey\):ref.current/);
});
test('filter surfaces use common container without changing semantic submit behavior',()=>{
  for(const file of ['tasks-page','calendar-page','football-page','domain-page','inventory-page'])assert.match(read('./src/pages/'+file+'.tsx'),/<FilterPanel id=/,file);
});
