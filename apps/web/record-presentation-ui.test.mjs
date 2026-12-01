import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('record presentation reuses common rows, heading and property layout',()=>{
  const domain=read('./src/pages/domain-page.tsx'),inventory=read('./src/pages/inventory-page.tsx');
  for(const source of [domain,inventory])assert.match(source,/<RecordRow/);
  assert.match(inventory,/<RecordHeading/);
  assert.match(read('./src/components/container-relations.tsx'),/<RecordHeading/);
  assert.match(inventory,/<PropertyRow label="所有人"/);
  assert.match(read('./src/components/encrypted-profile-fields.tsx'),/<PropertyRow label=\{<EncryptedFieldLabel>/);
});
test('common actions remain explicit, accessible, and preserve lifecycle confirmation',()=>{
  const menu=read('./src/components/ui/record-action-menu.tsx');
  assert.match(menu,/createPortal/);
  assert.match(menu,/aria-expanded=/);
  assert.match(menu,/e.key==='Escape'/);
  assert.match(menu,/e.key==='ArrowDown'/);
  assert.match(menu,/pointerdown/);
  assert.match(menu,/close\(true\);a.run\(\)/);
  const lifecycle=read('./src/components/record-lifecycle-menu.tsx');
  assert.match(lifecycle,/<RecordActionMenu/);
  assert.match(lifecycle,/window.confirm/);
  for(const file of ['health-page','inventory-page','domain-page'])assert.match(read('./src/pages/'+file+'.tsx'),/<RecordActionMenu/);
});
test('related and search results remain bounded with stale request and authority protection',()=>{
  const relations=read('./src/components/container-relations.tsx'),calendar=read('./src/pages/calendar-page.tsx'),domain=read('./src/pages/domain-page.tsx');
  assert.match(relations,/limit: '20'/);
  assert.match(relations,/g!==relationGeneration.current/);
  assert.match(relations,/isAuthorityError\(cause\)/);
  assert.match(relations,/当前已加载范围内暂无匹配内容/);
  assert.match(calendar,/loadedQuery===queryKey\?eventRows:\[\]/);
  assert.match(calendar,/searchActive \? 20 : 200/);
  assert.match(domain,/historyGeneration.current/);
  assert.match(domain,/new URLSearchParams\(\{limit:'20'\}\)/);
});
