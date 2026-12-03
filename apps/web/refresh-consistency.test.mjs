import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('normal page refresh actions reuse the task-style toolbar icon',()=>{
  const button=read('./src/components/ui/refresh-button.tsx');
  assert.match(button,/variant="ghost" size="icon"/);
  assert.match(button,/aria-label=\{label\}/);
  assert.match(button,/aria-busy=\{loading\}/);
  assert.match(button,/disabled=\{loading\|\|disabled\}/);
  assert.match(button,/loading\?'animate-spin'/);
  for(const name of ['home-page','calendar-page','tasks-page','domain-page','days-page','wishes-page','health-page','football-page','inventory-page']){
    const source=read('./src/pages/'+name+'.tsx');
    assert.match(source,/<RefreshButton /,name);
    assert.doesNotMatch(source,/aria-label="刷新"[^>]*onClick|>\s*刷新\s*<\/Button>/,name);
  }
  const content=read('./src/components/record-content.tsx');
  assert.match(content,/<RefreshButton label=\{'刷新'\+title\}/);
  const inventory=read('./src/pages/inventory-page.tsx');
  assert.match(inventory,/<Tabs label="物品详情"[^\n]*<RefreshButton/);
  assert.match(inventory,/<PageHeader[\s\S]*?<\/PageHeader>\s*\{space&&!recordId&&[^\n]*<RefreshButton/);
  assert.match(read('./src/pages/calendar-page.tsx'),/返回日历<\/Button><RefreshButton/);
  assert.doesNotMatch(read('./src/pages/calendar-page.tsx'),/hidden sm:inline-flex" aria-label="刷新"/);
});
