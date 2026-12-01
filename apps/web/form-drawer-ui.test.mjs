import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const drawer=read('./src/components/ui/form-drawer.tsx');
test('business popup forms share the responsive drawer; only the body scrolls',()=>{
  for(const [file,count] of [['calendar-page',1],['tasks-page',1],['domain-page',1],['days-page',2],['wishes-page',1],['health-page',5],['football-page',3],['football-performance-sheet',1],['football-manage-page',2]]){
    const source=read('./src/pages/'+file+'.tsx');
    assert.equal((source.match(/<FormDrawer /g)||[]).length,count,file);
    assert.doesNotMatch(source,/<form[^>]+(?:max-h-\[9[02]dvh\]|role="dialog")/);
  }
  assert.match(read('./src/components/ui/record-editor-modal.tsx'),/<FormDrawer/);
  assert.match(drawer,/items-end justify-center.*lg:items-stretch lg:justify-end/);
  assert.match(drawer,/lg:h-dvh.*lg:max-w-\[40rem\]/);
  assert.match(drawer,/<header className="flex shrink-0/);
  assert.match(drawer,/min-h-0 flex-1 space-y-4 overflow-y-auto/);
  assert.match(drawer,/<footer className="shrink-0/);
  assert.match(drawer,/safe-area-inset-bottom/);
  assert.match(drawer,/useModalScrollLock\(\)/);
  assert.match(drawer,/event.key==='Escape'/);
  assert.match(read('./src/styles.css'),/@keyframes form-drawer-right/);
  assert.match(read('./src/styles.css'),/@keyframes form-drawer-bottom/);
});
test('unlocked edit loads existing plaintext without dirtying it, only changed values encrypted on save',()=>{
  const page=read('./src/pages/inventory-page.tsx');
  assert.match(page,/crypto.current\(\).decryptText\(\{spaceId:space,modelKey:secretModel,recordId:secretRecord,fieldKey:secretField\},secretWire\)/);
  assert.match(page,/if\(live&&g===crypto.generation.current\)setSecret\(plain\)/);
  assert.match(page,/type="text" autoComplete="off" autoCorrect="off" spellCheck=\{false\}/);
  assert.match(page,/setSecret\(e.target.value\);setSecretChanged\(true\)/);
  assert.match(page,/if\(encrypted&&secretChanged\)/);
  assert.match(page,/\[crypto.lockEpoch\]/);
  assert.match(page,/setSecret\(''\);setSecretChanged\(false\)/);
  assert.match(page,/if\(e.key==='Enter'\)\{e.preventDefault\(\);void unlockEditor\(\);\}/);
  assert.doesNotMatch(page,/localStorage|sessionStorage|console\.(log|debug)/);
});
test('file selection is a shared dropzone and remains local pending save',()=>{
  const upload=read('./src/components/ui/file-upload-field.tsx');
  assert.match(upload,/onDrop=/);
  assert.match(upload,/input.current\?\.click\(\)/);
  assert.match(upload,/待保存/);
  assert.match(upload,/disabled=\{blocked\}/);
  assert.doesNotMatch(upload,/apiRequest|fetch\(|localStorage|sessionStorage/);
  for(const source of ['./src/pages/inventory-page.tsx','./src/pages/health-page.tsx','./src/components/record-content.tsx'])assert.match(read(source),/<FileUploadField/);
  assert.match(read('./src/pages/inventory-page.tsx'),/保存时在本机加密上传/);
});
