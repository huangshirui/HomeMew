import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('mounted parent routes retain list query state while detail deep links stay bounded',()=>{
  const app=read('./src/app.tsx'),domain=read('./src/pages/domain-page.tsx'),football=read('./src/pages/football-page.tsx');
  for(const [path,model] of [['activities','activity'],['goals','goal'],['habits','habit']]){
    assert.ok(app.includes('path="'+path+'" element={<DomainPage key="'+model+'" modelKey="'+model+'" />}>'));
  }
  assert.match(app,/path="football" element=\{<FootballPage \/>\}>[\s\S]*?path=":matchId"/);
  assert.match(domain,/useListReturn\(recordId,list.loaded&&!list.loading/);
  assert.match(football,/useListReturn\(matchId,list.loaded&&!list.loading/);
  assert.match(domain,/captureList\(\);navigate/);
  assert.match(football,/captureList\(\);/);
  assert.match(domain,/enabled:!!currentFamily&&!detailMode/);
  assert.match(football,/enabled:!!spaceId&&initializedScope===listScope&&!isDetail/);
  assert.match(football,/if\(!isDetail\)setFilters/);
  const hook=read('./src/lib/use-list-return.ts');
  assert.match(hook,/if\(!detailId&&pending.current&&ready\)/);
  assert.match(hook,/previousScope.current!==scope/);
  assert.doesNotMatch(hook,/localStorage|sessionStorage/);
});
test('standard form controls are reused without changing input semantics',()=>{
  for(const page of ['tasks-page','calendar-page','days-page','wishes-page','domain-page','inventory-page','health-page','football-page','football-manage-page','family-page','integrations-page','integration-detail-page']){
    assert.match(read('./src/pages/'+page+'.tsx'),/controlClass/,page);
  }
  const form=read('./src/components/ui/form-control.tsx');
  assert.match(form,/focus:ring-emerald-100/);
  assert.match(form,/disabled:opacity-60/);
});
test('management pages share rows and feedback without persisting credentials',()=>{
  const list=read('./src/pages/integrations-page.tsx'),detail=read('./src/pages/integration-detail-page.tsx');
  assert.match(list,/<RecordRow/);
  assert.match(list,/<RefreshButton/);
  assert.match(list,/<ListState/);
  assert.match(list,/g!==generation.current/);
  assert.match(list,/manager&&loadedScope===scope/);
  assert.match(detail,/system.id!==integrationId/);
  assert.match(detail,/isAuthorityError\(cause\)/);
  assert.match(detail,/scope!==scopeGeneration.current/);
  assert.match(detail,/onBindingChanged=\{\(\) => load\(\{ preserveContent: true \}\)\}/);
  assert.match(detail,/if\(!editingRef.current\)/);
  assert.match(read('./src/pages/family-page.tsx'),/const toast=useToast\(\)/);
  assert.match(read('./src/pages/settings-page.tsx'),/<RecordRow/);
  assert.doesNotMatch(list+detail,/localStorage|sessionStorage/);
});
