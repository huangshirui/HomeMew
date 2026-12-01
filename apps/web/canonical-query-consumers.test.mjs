import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Web Task, Wish, and Event lists use the LifeSpace structured Canonical Query endpoint', () => {
  const helper = read('src/lib/canonical-query.ts');
  const tasks = read('src/pages/tasks-page.tsx');
  const wishes = read('src/pages/wishes-page.tsx');
  const calendar = read('src/pages/calendar-page.tsx');

  assert.match(helper, /records\/query/);
  assert.match(helper, /method: 'POST'/);
  assert.match(helper, /context\?: \{ viewingTimezone: string \}/);
  assert.match(tasks, /queryModelRecords<TaskRecord>\(currentFamily!\.id,'task'/);
  assert.match(tasks, /search:\s*\{\s*text:\s*query\s*\}/);
  assert.match(tasks, /field:\s*'status',\s*op:\s*'eq'/);
  assert.match(wishes, /queryModelRecords<WishRecord>\(currentFamily!\.id,'wish'/);
  assert.match(wishes, /field:\s*'status',\s*op:\s*'eq'/);
  assert.match(calendar, /queryModelRecords<EventRecord>\(currentFamily\.id, 'event'/);
  assert.match(calendar, /field: 'when'/);
  assert.match(calendar, /op: 'overlaps'/);
  assert.match(calendar, /kind: 'local_date_window'/);
  assert.match(calendar, /context: \{ viewingTimezone: currentFamily\.timezone \}/);
  assert.doesNotMatch(calendar, /rangeStart/);
  assert.doesNotMatch(calendar, /calendarStart:asc/);
});

test('Web Space invite bearer tokens stay in request bodies instead of URL paths', () => {
  const family = read('src/pages/family-page.tsx');
  assert.match(family, /'\/api\/family-invites\/preview'/);
  assert.match(family, /JSON\.stringify\(\{ token \}\)/);
  assert.match(family, /'\/api\/family-invites\/join'/);
  assert.doesNotMatch(family, /space-invites\/\$\{pathToken\}/);
});
