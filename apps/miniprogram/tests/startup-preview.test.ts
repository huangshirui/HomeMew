import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { clearStartupPreview, readStartupPreview, rememberStartupFamily, saveStartupSections, STARTUP_PREVIEW_KEY } from '../miniprogram/services/startup-preview.ts';
const storage = new Map<string, any>();
const now = Date.parse('2026-11-30T00:00:00Z');
const family = { id: 'spc_one', name: 'Synthetic', avatarUrl: null, timezone: 'Asia/Shanghai', role: 'admin' };
(globalThis as any).wx = { getStorageSync: (key: string) => storage.get(key), setStorageSync: (key: string,value: unknown) => storage.set(key,value), removeStorageSync: (key: string) => storage.delete(key) };
beforeEach(() => {
  storage.clear(); storage.set('runtimeEnvironment','production'); storage.set('currentFamilyId',family.id);
  storage.set('accessToken','synthetic-token'); storage.set('tokenExpiresAt',new Date(now+3600000).toISOString());
});
test('presentation cache is bound to the local verified session and contains no role or token',()=>{
  rememberStartupFamily('usr_a',family,2,now);
  saveStartupSections('usr_a',family.id,'scope',[{key:'events',title:'Today',rows:[{key:'0',title:'Example',detail:'12:00'}]}],now);
  const snapshot=readStartupPreview(now)!;
  assert.equal(snapshot.family.name,'Synthetic');assert.equal(snapshot.sections[0].rows[0].title,'Example');
  assert.equal('role' in snapshot.family,false);assert.equal(JSON.stringify(snapshot).includes('synthetic-token'),false);
  storage.set('currentFamilyId','spc_other');assert.equal(readStartupPreview(now),null);
  storage.set('currentFamilyId',family.id);storage.set('runtimeEnvironment','staging');assert.equal(readStartupPreview(now),null);
});
test('missing, expiring or changed session does not expose data',()=>{
  rememberStartupFamily('usr_a',family,1,now);
  assert.equal(readStartupPreview(now+3500000),null);
  storage.delete('accessToken');assert.equal(readStartupPreview(now),null);
  storage.set('accessToken','new');storage.set('tokenExpiresAt',new Date(now+7200000).toISOString());
  assert.equal(readStartupPreview(now),null);
  clearStartupPreview();assert.equal(storage.has(STARTUP_PREVIEW_KEY),false);
});
test('a changed user replaces the previous snapshot and section writes are scope-bound',()=>{
  rememberStartupFamily('usr_a',family,1,now);
  saveStartupSections('usr_a',family.id,'a',[{key:'a',title:'A',rows:[]}],now);
  rememberStartupFamily('usr_b',family,1,now+1);
  saveStartupSections('usr_a',family.id,'a',[{key:'a',title:'A',rows:[]}],now+2);
  assert.equal(readStartupPreview(now+2)?.sections.length,0);
  rememberStartupFamily('usr_b',null,0,now+3);assert.equal(readStartupPreview(now+3),null);
});
