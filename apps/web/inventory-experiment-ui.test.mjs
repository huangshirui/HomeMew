import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const page=read('./src/pages/inventory-page.tsx');
test('inventory registers desktop, mobile and detail routes',()=>{
  assert.match(read('./src/app.tsx'),/path="inventory"/);
  assert.match(read('./src/app.tsx'),/path="inventory" element=\{<InventoryPage \/>\}>[\s\S]*?path=":recordId"/);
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
  assert.match(page,/EncryptedProfileFields/);
});

const content=read('./src/components/record-content.tsx');
const encrypted=read('./src/components/encrypted-profile-fields.tsx');
const session=read('./src/lib/space-crypto.ts');
test('Task reverse lookup uses exact tagged indexed contains and versioned actions',()=>{
  assert.match(page,/field:'subject',op:'contains',value:\{kind:'record',modelKey:'managed_thing',recordId\}/);
  assert.match(page,/actions\/['"]\+action/);
  assert.match(page,/version:task.version/);
});
test('Content uses parent-bound routes and independent version',()=>{
  assert.match(content,/\/content'/);
  assert.match(content,/\/file-uploads'/);
  assert.match(content,/\/file-download'/);
  assert.match(content,/version:entry.version/);
  assert.match(content,/credentials:'omit',redirect:'error'/);
});
test('encrypted fields use the canonical client SDK, never a plaintext mutation',()=>{
  assert.match(session,/\/crypto\/browser.mjs/);
  assert.match(session,/lockAll\(\)/);
  assert.match(session,/5\*60\*1000/);
  assert.match(session,/visibilitychange/);
  assert.match(page,/encryptText\(\{spaceId:space,modelKey:encrypted,recordId:profileId!,fieldKey\},secret\)/);
  assert.match(page,/profileData\[fieldKey\]=secret\?await crypto\.current\(\)\.encryptText/);
  assert.match(encrypted,/encryption:'lsf1'/);
  assert.match(encrypted,/encryptFile\(\{spaceId,fileId:upload.fileId\},bytes\)/);
  assert.match(encrypted,/application\/octet-stream/);
  assert.match(encrypted,/decryptFile\(\{spaceId,fileId:id\},bytes,info.size\)/);
  assert.doesNotMatch(session+encrypted,/localStorage|sessionStorage|console\.(log|debug)/);
});
test('SDK is pinned and generated at build time, not copied into repository',()=>{
  const build=read('./prepare-crypto-assets.mjs');
  assert.match(build,/87d24693057fc1dd9d25d549993af729c4bf29b6/);
  assert.match(build,/LifeSpace SDK source integrity mismatch/);
  assert.match(build,/platform:'browser'/);
  assert.match(read('./package.json'),/"hash-wasm": "4.12.0"/);
});

test('inventory reuses native record icon presentation and bounded icon BFF',()=>{
  assert.match(page,/presentationToSave\(space,draft.model,draft.icon/);
  assert.match(page,/<RecordTitleField/);
  assert.match(read('./src/components/record-title-field.tsx'),/<RecordIconField/);
  assert.match(page,/modelKey="managed_thing"/);
  assert.match(page,/modelKey="thing_type"/);
  assert.match(read('./worker.mjs'),/person_group\|managed_thing\|thing_type/);
});
test('inventory lifecycle uses versioned Actions, never direct status PATCH',()=>{
  assert.match(page,/setLifecycle\('managed_thing',thing,action\)/);
  assert.match(page,/setLifecycle\('task_plan',p,action\)/);
  assert.doesNotMatch(page,/setLifecycle\('thing_type'|JSON\.stringify\(\{status,version:row\.version\}\)/);
  assert.match(page,/path\(space,model,row\.id\)\+'\/actions\/'\+action,\{method:'POST',body:JSON\.stringify\(\{version:row\.version\}\)\}/);
  assert.match(page,/!lifecycleActions\(model,row\.status\)\.includes\(action\)/);
  assert.match(page,/setThing\(saved\);onChanged\(\)/);
  assert.doesNotMatch(page,/skip-occurrence|跳过本次/);
  assert.match(page,/仅取消本次任务；如不希望继续生成，请先暂停或终止对应维护计划/);
  assert.match(page,/actOnTask\(t,'cancel'\)/);
  assert.match(read('./src/lib/inventory-list-query.mjs'),/predicate\('typeRef','contains',typeRef\)/);
  assert.doesNotMatch(page,/method:'DELETE'/);
});
test('inventory lifecycle menus match published ManagedThing v4 and TaskPlan v2 guards',()=>{
  // Extract the data-only literal and compare all states, including terminal states.
  const literal=page.match(/const lifecycleByStatus:[^\n]+ = (\{[\s\S]*?\n\});/)?.[1];
  assert.ok(literal);
  const mapping=JSON.parse(literal.replace(/([a-z_]+):/g,'"$1":').replaceAll("'",'"').replace(/,\s*}/g,'}'));
  assert.deepEqual(mapping,{
    managed_thing:{active:['deactivate','mark-lost','dispose','retire'],inactive:['activate','mark-lost','dispose','retire'],lost:['recover','retire'],disposed:[],retired:[]},
    task_plan:{active:['pause','retire'],paused:['resume','retire'],retired:[]}
  });
  assert.match(page,/lifecycleActions\('managed_thing',thing\.status\)\.map/);
  assert.match(page,/lifecycleActions\('task_plan',p\.status\)\.map/);
  assert.doesNotMatch(page,/恢复使用/);
});
test('ThingType v3 has no status and governed model drafts do not submit status',()=>{
  assert.doesNotMatch(page,/renderStatus|status:row\?\.status|draft\.data\.status|update\('status'|t\.status==='active'/);
  assert.match(page,/types\.some\(t=>t\.id===data\.typeRef\)/);
  assert.match(page,/types\.map\(t=>\(\{value:t\.id,label:t\.name/);
  assert.match(page,/const \[statusFilter,setStatusFilter\]=useState\('active'\)/);
});



test('inventory inherits HomeMew mobile header and on-demand filters',()=>{
  assert.match(page, /mobileActions=/);
  assert.match(page, /aria-expanded=\{filterOpen\}/);
  assert.match(page, /!typeMode&&filterOpen/);
  assert.match(page, /mobileBackTo=\{recordId\|\|typeMode\?/);
  assert.match(page, /\/inventory\?view=types/);
  assert.match(page, /<RefreshButton loading=\{loading\|\|list.loading\|\|list.more\} disabled=\{busy\|\|taskBusy\|\|!!draft\} onRefresh=\{refresh\}/);
});
test('inventory and encrypted editors share responsive host modal',()=>{
  const wrapper=read('./src/components/ui/record-editor-modal.tsx');
  assert.match(wrapper,/<FormDrawer/);
  const modal=read('./src/components/ui/form-drawer.tsx');
  for(const source of [page,encrypted]){
    assert.match(source, /<RecordEditorModal/);
    assert.doesNotMatch(source, /<form className=/);
  }
  assert.match(modal,/useModalScrollLock\(\)/);
  assert.match(modal,/showScrollbarWhileScrolling/);
  assert.match(modal,/role="dialog" aria-modal="true"/);
  assert.match(modal,/items-end.*lg:justify-end/);
  assert.match(modal,/max-h-\[94dvh\]/);
  assert.match(modal,/safe-area-inset-bottom/);
  assert.match(encrypted,/if\(!crypto.unlocking\)setUnlockOpen\(false\)/);
});


test('ThingType V2 has no user or generated key and no obsolete key query',()=>{
  assert.doesNotMatch(page,/类型标识|data\.key|t\.key|key:'key'|field:'key'/);
  assert.match(page,/const typeFields: Field\[\] = \[\{key:'name'/);
});
test('ManagedThing V3 permits unclassified creation and later classification',()=>{
  assert.match(page,/if\(d\.row\?\.typeRef\|\|!data\.typeRef\)delete data\.typeRef/);
  assert.match(page,/disabled=\{!!draft\.row\?\.typeRef\|\|partial\}/);
  assert.match(page,/label="类型（选填）"/);
  assert.match(page,/value:'',label:'未分类'/);
  assert.match(page,/r\.typeRef\?[^\n]+:'未分类'/);
  assert.match(page,/thing\.typeRef\?[^\n]+:'未分类'/);
  assert.doesNotMatch(page,/请选择物品类型|请先新增或启用物品类型|!typeMode&&!types\.some/);
  assert.match(page,/if\(draft\.model==='thing_type'&&draft\.row\)delete data\.profileModelKey/);
});


test('object editor coordinates profile fields and acknowledged partial commits',()=>{
  assert.match(page,/saveObject\(draft\)/);
  assert.match(page,/profileDraft/);
  assert.match(page,/if\(!partial\)/);
  assert.match(page,/setPartial\(true\);setDraft\(\{\.\.\.d,row:item/);
  assert.match(page,/fieldset disabled=\{partial\}/);
  assert.match(page,/setUncertain\(true\)/);
  assert.match(page,/submitDisabled=\{!canEdit\|\|uncertain\|\|crypto.unlocking\|\|secretLoading\}/);
  assert.match(page,/window.crypto.randomUUID\(\)/);
  assert.match(page,/uploadEncryptedDocument\(crypto,space,encrypted,file,pd.row\?\.id\)/);
  assert.doesNotMatch(page,/添加档案|请先创建基本档案/);
});
test('details preserve data and scope loads to visited tabs',()=>{
  assert.match(page,/<Tabs label="物品详情"/);
  assert.match(page,/if\(!space\|\|!recordId\|\|!plansVisited\)return/);
  assert.match(page,/if\(!space\|\|!recordId\|\|!tasksVisited\)return/);
  assert.match(page,/hidden=\{tab!=='overview'\}/);
  assert.match(page,/setThing\(item\)/);
  assert.doesNotMatch(page,/setThing\(null\);setProfile\(\[\]\);setPlans/);
  assert.doesNotMatch(page,/\{notice&&/);
});
test('shared Space crypto survives saves but clears plaintext on lock',()=>{
  assert.match(read('./src/components/app-shell.tsx'),/<SpaceCryptoProvider key=/);
  assert.match(session,/unlock\(spaceId,password,config\)/);
  assert.match(page,/\[crypto.lockEpoch\]/);
  assert.match(page,/sensitiveInvalidated.current=true/);
  assert.match(encrypted,/••••••••••/);
  assert.match(encrypted,/<EyeOff/);
  assert.match(encrypted,/mounted.current&&g===crypto.generation.current/);
  assert.doesNotMatch(page+session+encrypted,/localStorage|sessionStorage|console\.(log|debug)/);
});
test('Content is reusable, collapsed by default, incrementally paged and lazily loads raster images',()=>{
  assert.match(content,/export function RecordContent\(props:ContentProps\)/);
  assert.match(content,/defaultExpanded=false/);
  assert.match(content,/if\(!started\)return/);
  assert.match(content,/IntersectionObserver/);
  assert.match(content,/loading="lazy"/);
  assert.match(content,/URL.revokeObjectURL/);
  assert.match(content,/editing&&writable/);
  assert.match(content,/replaceEntries\(\[\.\.\.entriesRef\.current\.filter/);
  assert.doesNotMatch(content,/managed_thing|credential_profile/);
});
test('Toast is global, transient and shared by inventory and Content',()=>{
  const toast=read('./src/components/ui/toast.tsx');
  assert.match(read('./src/app.tsx'),/<ToastProvider>/);
  assert.match(toast,/2500/);
  assert.match(toast,/clearTimeout/);
  assert.match(page,/useToast\(\)/);
  assert.match(content,/useToast\(\)/);
});

test('initial detail skeleton and real detail are mutually exclusive; refresh retains content',()=>{
  const skeleton=read('./src/components/ui/record-detail-skeleton.tsx');
  assert.match(page,/recordId&&!loaded&&!thing\?<RecordDetailSkeleton/);
  assert.match(page,/\{recordId&&loaded&&thing&&<>/);
  assert.match(page,/const \[ts,item\]=await Promise.all/);
  const load=page.slice(page.indexOf('const [ts,item]'),page.indexOf('const update='));
  assert.ok(load.indexOf('const pr=await')<load.indexOf('setTypes(ts);setThing(item)'));
  assert.match(skeleton,/size-14 shrink-0 rounded-2xl/);
  assert.match(skeleton,/grid-cols-\[minmax\(0,2fr\)_minmax\(0,3fr\)\]/);
  assert.match(page,/selectedProfile&&!sectionError/);
});
test('maintenance plans use TaskPlan required recurrence and exact subject identity',()=>{
  assert.doesNotMatch(page,/maintenance_plan/);
  assert.match(page,/all\(space,'task_plan',\{filter:\{field:'subject',op:'contains',value:\{kind:'record',modelKey:'managed_thing',recordId\}\}/);
  assert.match(page,/draftFor\('task_plan',planFields,row,\{\.\.\.\(!row\?\{subject:\{kind:'record',modelKey:'managed_thing',recordId:thing.id\}\}/);
  assert.match(page,/key:'firstDueDate',label:'首次执行日期',type:'date',required:true/);
  assert.match(page,/if\(!data.recurrence\)throw new Error/);
  assert.match(page,/<RecurrenceEditor required/);
  assert.match(read('./src/components/recurrence-editor.tsx'),/required\?<option value="" disabled>/);
});


test('Content is an inline editor with caller-owned title and no drawer',()=>{
  assert.doesNotMatch(content,/RecordEditorModal|FormDrawer/);
  assert.match(content,/title='补充内容'/);
  assert.match(page,/<RecordContent[^>]*title="其它信息"/);
  assert.match(content,/editing&&writable/);
  assert.match(content,/placeholder="标题（选填）"/);
  assert.match(content,/onChange=\{e=>change\(key,entry,\{text:e.target.value\}\)\}/);
  assert.match(content,/FileUploadField/);
  assert.match(content,/上传并保存/);
});
test('Content serializes versioned auto saves and protects unsaved changes',()=>{
  assert.match(content,/window.setTimeout\(\(\)=>void saveNext\(\),650\)/);
  assert.match(content,/mutation.current\|\|paging.current/);
  assert.match(content,/!composing.current.has\(key\)/);
  assert.match(content,/version:entry.version,\.\.\.fields/);
  assert.match(content,/if\(latest===d\)clearDraft\(key\)/);
  assert.match(content,/e.status>=500\|\|e.status===409/);
  assert.match(content,/if\(!current\|\|current.locked/);
  assert.match(content,/markContentPending\(owner.current/);
  assert.match(content,/disabled=\{pending\} onRefresh=\{refresh\}/);
  assert.match(content,/if\(Object.keys\(draftsRef.current\).length\|\|mutation.current\)return/);
  assert.doesNotMatch(content,/localStorage|sessionStorage|sendBeacon/);
  const pending=read('./src/lib/content-pending.ts');
  assert.match(pending,/addEventListener\('beforeunload'/);
  assert.match(pending,/removeEventListener\('beforeunload'/);
  assert.match(read('./src/components/content-navigation-guard.tsx'),/useBlocker/);
  assert.match(read('./src/main.tsx'),/createBrowserRouter/);
  assert.match(read('./src/app.tsx'),/<ContentNavigationGuard/);
  assert.match(read('./src/components/household-provider.tsx'),/if\(!confirmContentLeave\(\)\)return/);
});
test('Content drag order uses per-entry versions and only a completely loaded list',()=>{
  assert.match(content,/contentOrderDiff\(entriesRef.current,desired\)/);
  assert.match(content,/version:step.version,sortOrder:step.sortOrder/);
  assert.match(content,/const canReorder=editing&&writable&&!dirty&&!saving&&\(!busy\|\|ordering\)&&!loading&&!cursor&&!error/);
  assert.match(content,/onPointerDown=\{e=>startDrag\(e,entry.id\)\}/);
  assert.match(content,/aria-label="上移"/);
  assert.match(content,/aria-label="下移"/);
  assert.match(content,/排序未完全确认/);
});

test('Content reorder paints immediately, debounces final order and reconciles only once',()=>{
  const drop=content.slice(content.indexOf('  function reorder('),content.indexOf('  function finishReorder('));
  const persist=content.slice(content.indexOf('  async function persistReorders('),content.indexOf('  const canReorder='));
  assert.match(drop,/orderView.current\?\?entriesRef.current/);
  assert.ok(drop.indexOf('setEntries(orderView.current)')<drop.indexOf('orderDebouncer.current.schedule('));
  assert.match(drop,/orderDebouncer.current.schedule\(\(\)=>persistReorders\(g\)\)/);
  assert.match(persist,/contentOrderDiff\(entriesRef.current,desired\)/);
  assert.match(persist,/if\(orderView.current!==desired\)return/);
  assert.match(persist,/entriesRef.current=ordered/);
  assert.doesNotMatch(persist,/setEntries\(|replaceEntries\(|toast\(/);
  assert.match(content,/orderDebouncer.current.cancel\(\);orderView.current=null;setEntries\(entriesRef.current\)/);
  assert.match(persist,/if\(authority\(e\)\)denied\(\)/);
  assert.match(content,/generation.current\+\+;orderDebouncer.current.cancel\(\);markContentPending/);
  assert.doesNotMatch(content,/orderQueue/);
});

test('maintenance Task expiry is a distinct terminal state and calendar policies survive edit',()=>{
  assert.match(page,/expired:'已失效'/);
  assert.match(page,/taskStatuses\[t.status\?\?''\]\?\?'未知状态'/);
  assert.match(page,/taskCanAct\(t,'complete'\)\|\|taskCanAct\(t,'reopen'\)/);
  assert.match(page,/\|\|!taskCanAct\(task,action\)\)return/);
  assert.match(page,/return task.status==='pending';/);
  assert.match(page,/最后有效日期/);
  assert.match(page,/draft.row.expireAfterDays!=null/);
  assert.doesNotMatch(page,/update\('(generateAheadDays|expireAfterDays|allowAccumulation)'/);
});
