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
  assert.match(encrypted,/encryptText\(context,text\)/);
  assert.match(encrypted,/patchEncrypted\(\{\[fieldKey\]:wire\}/);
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
  assert.match(page,/<RecordIconField/);
  assert.match(page,/modelKey="managed_thing"/);
  assert.match(page,/modelKey="thing_type"/);
  assert.match(read('./worker.mjs'),/person_group\|managed_thing\|thing_type/);
});
test('inventory lifecycle retains history and uses governed task Actions',()=>{
  assert.match(page,/setLifecycle\('managed_thing'/);
  assert.match(page,/setLifecycle\('maintenance_plan'/);
  assert.match(page,/setLifecycle\('thing_type'/);
  assert.match(page,/actOnTask\(t,'skip-occurrence'\)/);
  assert.match(page,/actOnTask\(t,'cancel'\)/);
  assert.match(page,/JSON.stringify\(\{status,version:row.version\}\)/);
  assert.match(page,/and:\[relation\('typeRef',typeFilter\),\{field:'status',op:'eq'/);
  assert.doesNotMatch(page,/method:'DELETE'/);
});
