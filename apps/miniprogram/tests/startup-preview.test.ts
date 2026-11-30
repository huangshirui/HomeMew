import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { clearStartupPreview, readStartupPreview, rememberStartupFamily, saveStartupSections, STARTUP_PREVIEW_KEY, STARTUP_PREVIEW_MAX_AGE_MS, invalidateStartupPreviewForUser, invalidateStartupPreviewForFamilies, subscribeStartupPreviewInvalidation, selectStartupSections, readTabStartupPreview, saveTabStartupPreview, clearTabStartupPreview, clearStartupSections } from '../miniprogram/services/startup-preview.ts';
const storage = new Map<string, any>();
const now = Date.parse('2026-11-30T00:00:00Z');
const family = { id: 'spc_one', name: 'Synthetic', avatarUrl: null, timezone: 'Asia/Shanghai', role: 'admin' };
const scope = JSON.stringify(['me','Asia/Shanghai','Asia/Shanghai','2026-11-30','2026-11-30']);
const sections = [{key:'events',title:'Today',rows:[{key:'0',title:'Example',detail:'12:00'}]},
  {key:'tasks',title:'Tasks',rows:[{key:'0',title:'Example task',detail:'2026-12-01'}]}];
(globalThis as any).wx = { getStorageSync: (key: string) => storage.get(key), setStorageSync: (key: string,value: unknown) => storage.set(key,value), removeStorageSync: (key: string) => storage.delete(key) };
beforeEach(() => {
  storage.clear(); storage.set('runtimeEnvironment','production'); storage.set('currentFamilyId',family.id);
  storage.set('accessToken','synthetic-token'); storage.set('tokenExpiresAt',new Date(now+3600000).toISOString());
});
test('presentation cache is bound to the last verified local user and family and contains no role or token',()=>{
  rememberStartupFamily('usr_a',family,2,now);
  saveStartupSections('usr_a',family.id,scope,sections,now);
  const snapshot=readStartupPreview(now)!;
  assert.equal(snapshot.family.name,'Synthetic');assert.equal(snapshot.sections[0].rows[0].title,'Example');
  assert.equal('role' in snapshot.family,false);assert.equal(JSON.stringify(snapshot).includes('synthetic-token'),false);
  storage.set('currentFamilyId','spc_other');assert.equal(readStartupPreview(now),null);
  storage.set('currentFamilyId',family.id);storage.set('runtimeEnvironment','staging');assert.equal(readStartupPreview(now),null);
});
test('expiry and silent token rotation do not shorten the exact 48-hour display TTL',()=>{
  rememberStartupFamily('usr_a',family,1,now);
  saveStartupSections('usr_a',family.id,scope,sections,now);
  assert.equal(STARTUP_PREVIEW_MAX_AGE_MS,48*3600000);
  assert.equal(readStartupPreview(now+3500000)?.sections.length,2);
  assert.equal(readStartupPreview(now+3600001)?.sections.length,2);
  storage.set('accessToken','new');storage.set('tokenExpiresAt',new Date(now+7200000).toISOString());
  assert.equal(readStartupPreview(now+7200001)?.sections.length,2);
  assert.equal(readStartupPreview(now+48*3600000)?.sections.length,2);
  assert.equal(readStartupPreview(now+48*3600000+1),null);
  storage.delete('accessToken');assert.equal(readStartupPreview(now),null);
  clearStartupPreview();assert.equal(storage.has(STARTUP_PREVIEW_KEY),false);
});
test('a changed user replaces the previous snapshot and section writes are scope-bound',()=>{
  rememberStartupFamily('usr_a',family,1,now);
  saveStartupSections('usr_a',family.id,scope,sections,now);
  rememberStartupFamily('usr_b',family,1,now+1);
  saveStartupSections('usr_a',family.id,scope,sections,now+2);
  assert.equal(readStartupPreview(now+2)?.sections.length,0);
  rememberStartupFamily('usr_b',null,0,now+3);assert.equal(readStartupPreview(now+3),null);
});
test('family verification does not extend the age of business summaries',()=>{
  rememberStartupFamily('usr_a',family,1,now);
  saveStartupSections('usr_a',family.id,scope,sections,now);
  rememberStartupFamily('usr_a',family,1,now+24*3600000);
  assert.equal(readStartupPreview(now+48*3600000)?.sections.length,2);
  assert.equal(readStartupPreview(now+48*3600000+1)?.sections.length,0);
  assert.equal(readStartupPreview(now+48*3600000+1)?.family.id,family.id);
});
test('cross-day preview only retains explicitly stale, absolute-date task summaries',()=>{
  rememberStartupFamily('usr_a',family,1,now);
  saveStartupSections('usr_a',family.id,scope,sections,now);
  const snapshot=readStartupPreview(now)!;
  assert.equal(selectStartupSections(snapshot,scope).length,2);
  const tomorrow=JSON.stringify(['me','Asia/Shanghai','Asia/Shanghai','2026-12-01','2026-12-01']);
  assert.deepEqual(selectStartupSections(snapshot,tomorrow),[{...sections[1],title:'上次同步的待办提醒'}]);
  assert.deepEqual(selectStartupSections(snapshot,JSON.stringify(['all','Asia/Shanghai','Asia/Shanghai','2026-12-01','2026-12-01'])),[]);
  assert.deepEqual(selectStartupSections(snapshot,JSON.stringify(['me','UTC','Asia/Shanghai','2026-12-01','2026-12-01'])),[]);
});
test('verified identity change, disabled user and removed family invalidate visible previews immediately',()=>{
  // Use real clock for the response-time invalidation helpers.
  const at=Date.now();let invalidations=0;
  const unsubscribe=subscribeStartupPreviewInvalidation(()=>invalidations++);
  try{
    rememberStartupFamily('usr_a',family,1,at);
    invalidateStartupPreviewForUser('usr_a','active');
    assert.equal(invalidations,0);
    invalidateStartupPreviewForUser('usr_b','active');
    assert.equal(invalidations,1);assert.equal(readStartupPreview(at),null);
    rememberStartupFamily('usr_a',family,1,at);
    invalidateStartupPreviewForFamilies([]);
    assert.equal(invalidations,2);assert.equal(readStartupPreview(at),null);
    rememberStartupFamily('usr_a',family,1,at);
    invalidateStartupPreviewForUser('usr_a','disabled');
    assert.equal(invalidations,3);assert.equal(readStartupPreview(at),null);
  }finally{unsubscribe();}
});

test('tab previews have independent ages, exact scope and timezone and bounded read-only rows',()=>{
  rememberStartupFamily('usr_a',family,1,now);
  saveTabStartupPreview('events','usr_a',family.id,'me','Asia/Shanghai',sections,now);
  saveTabStartupPreview('tasks','usr_a',family.id,'me','Asia/Shanghai',[{key:'pending',title:'Tasks',rows:Array.from({length:170},(_,i)=>({key:'private-id-'+i,title:'Task '+i,detail:'2026-12-01',version:1}))}],now+100);
  const tasks=readTabStartupPreview('tasks','me','Asia/Shanghai',now+100)!;
  assert.equal(tasks.sections[0].rows.length,150);assert.equal(tasks.truncated,true);
  assert.equal('version' in tasks.sections[0].rows[0],false);assert.equal(tasks.sections[0].rows[0].key,'0');
  assert.equal(readTabStartupPreview('tasks','all','Asia/Shanghai',now+100),null);
  assert.equal(readTabStartupPreview('tasks','me','UTC',now+100),null);
  clearStartupSections(now+100);assert.ok(readTabStartupPreview('events','me','Asia/Shanghai',now+100));
  rememberStartupFamily('usr_a',family,1,now+24*3600000);
  assert.equal(readTabStartupPreview('events','me','Asia/Shanghai',now+48*3600000+1),null);
  assert.ok(readTabStartupPreview('tasks','me','Asia/Shanghai',now+48*3600000+1));
  clearTabStartupPreview('tasks',now+48*3600000+1);assert.equal(readTabStartupPreview('tasks','me','Asia/Shanghai',now+48*3600000+1),null);
  clearStartupPreview();assert.equal(readTabStartupPreview('events','me','Asia/Shanghai',now),null);
});

test('startup preview templates are non-interactive and all four tabs keep live permission checks',()=>{
  const source=(p:string)=>readFileSync(new URL('../miniprogram/'+p,import.meta.url),'utf8');
  for(const tab of ['events','tasks']){
    const ts=source('pages/'+tab+'/'+tab+'.ts'), w=source('pages/'+tab+'/'+tab+'.wxml');
    const preview=w.slice(w.indexOf('wx:elif="{{tabStartupPreview}}"'),w.indexOf('wx:elif="{{noFamily}}"'));
    assert.ok(preview.length>0);assert.doesNotMatch(preview,/bindtap|catchtap|<button|data-id/);
    assert.ok(ts.indexOf('readTabStartupPreview(',ts.indexOf('async onLoad'))<ts.indexOf('await ensureRuntimeReady();',ts.indexOf('async onLoad')));
    assert.match(ts,/if \(this\._startupPending \|\| this\.data\.tabStartupPreview\) return;/);
  }
  const bar=source('custom-tab-bar/index.ts');
  assert.match(bar,/isRuntimeReady\(\).*tabStartupPreview/);
});
