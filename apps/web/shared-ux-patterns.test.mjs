import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const page=read('./src/pages/inventory-page.tsx'),view=read('./src/components/ui/view-switch.tsx'),encrypted=read('./src/components/encrypted-profile-fields.tsx');
test('content navigation and state switches use shared controls',()=>{
  for(const file of ['inventory-page','health-page','football-page','football-manage-page'])assert.match(read('./src/pages/'+file+'.tsx'),/<Tabs label=/);
  for(const file of ['tasks-page','calendar-page','domain-page','days-page','wishes-page'])assert.match(read('./src/pages/'+file+'.tsx'),/<SegmentedControl label=/);
  assert.match(view,/role="tablist"/);assert.match(view,/ArrowRight/);assert.match(view,/aria-pressed/);
});
test('inventory list uses bounded pages, defaults to active and retains view on detail navigation',()=>{
  assert.match(page,/useState\('active'\)/);
  assert.match(page,/useCursorList<Row,PartitionCursor>/);
  assert.doesNotMatch(page,/all\(space,'managed_thing'/);
  assert.match(page,/loadPartitionPage\(queries,cursor/);
  assert.match(page,/reminderQuery\(mode,today\)/);
  assert.match(page,/setStatusFilter\('active'\);setExpiry\('all'\)/);
  assert.match(page,/hidden=\{!!recordId\}/);
  assert.match(page,/onOpenDetail=\{\(\)=>\{scroll.current=window.scrollY;/);
  assert.match(page,/<CursorListFooter/);
  assert.match(read('./src/components/ui/cursor-list-footer.tsx'),/IntersectionObserver/);
  assert.match(read('./src/components/record-icon.tsx'),/loading="lazy"/);
  assert.match(page,/value="expiry-asc"/);assert.match(page,/value="expiry-desc"/);
});
test('one eye unlocks and reveals, field lock is passive, files stay explicit',()=>{
  assert.match(encrypted,/await crypto.unlock\(p,modelKey\);if\(!mounted.current\)return;setUnlockOpen\(false\);await reveal\(\)/);
  assert.match(encrypted,/aria-label=\{crypto.unlocked&&revealed\?'隐藏加密属性':'查看加密属性'\}/);
  assert.doesNotMatch(encrypted,/aria-label="解锁扫描件"|aria-label="锁定"/);
  assert.match(encrypted,/crypto.unlocked&&revealed&&docIds.map/);
  assert.match(encrypted,/<EncryptedFieldLabel>证件扫描件/);
  assert.doesNotMatch(read('./src/components/ui/encrypted-field-label.tsx'),/onClick|<button/);
});

test('related detail tabs and football mutation feedback reuse common primitives',()=>{
  assert.match(read('./src/components/container-relations.tsx'),/<Tabs label="详情内容"/);
  for(const file of ['football-page','football-manage-page']){const source=read('./src/pages/'+file+'.tsx');assert.match(source,/const toast=useToast\(\)/);assert.doesNotMatch(source,/setSuccess\(|\{success &&/);}
});
