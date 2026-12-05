import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('manual location writes canonical name-only objects for direct and atomic Event writes',()=>{
  const source=read('./src/lib/location-value.ts');
  const fn=source.match(/export function eventLocationDraftValue[\s\S]*?\n}/)[0]
    .replace(/export function eventLocationDraftValue\(name: string, previous\?: EventLocation\): EventLocation/,'function eventLocationDraftValue(name, previous)');
  const value=new Function(fn+';return eventLocationDraftValue')();
  assert.deepEqual(value('  场馆  '),{name:'场馆'});
  assert.equal(value('  '),null);
  const old={name:'场馆',coordinates:{latitude:31,longitude:121}};
  assert.deepEqual(value('场馆',old),old);
  assert.deepEqual(value('新场馆',old),{name:'新场馆'});
  assert.match(read('./src/pages/calendar-page.tsx'),/eventLocationDraftValue\(draft.location, previousLocation\)/);
  assert.match(read('./src/components/container-relations.tsx'),/eventPayload\(eventDraft\)/);
});
test('related records open by identity and use existing editors with versioned writes',()=>{
  const source=read('./src/components/record-opener.tsx'),container=read('./src/components/container-relations.tsx');
  for(const editor of ['EventEditor','TaskEditor','DayEditor','WishEditor','DomainEditor'])assert.ok(source.includes('<'+editor));
  assert.match(source,/apiRequest<R>\(url\)/);
  assert.match(source,/method:'PATCH'/);
  assert.match(source,/version:record.version/);
  assert.match(source,/ownerPersonId===personId/);
  assert.match(source,/subjectPersonId===personId/);
  assert.match(source,/status!=='archived'/);
  assert.match(container,/onClick=\{\(\)=>setOpened/);
  assert.match(container,/setOutgoing\(update\);setIncoming\(update\)/);
  assert.match(container,/limit: '20'/);
});

test('countdown cards use the same opener without refreshing unrelated day records',()=>{
  const container=read('./src/components/container-relations.tsx');
  assert.match(container,/setOpened\(\{modelKey:'day_record',recordId:id\}\)/);
  assert.match(container,/\[countdownIds, spaceId, countdownRefresh\]/);
  assert.match(container,/setCountdowns\(previous=>previous\[opened.recordId\]/);
});
