import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const relations = read('./src/components/container-relations.tsx');
const domain = read('./src/pages/domain-page.tsx');
const actions = read('./src/components/record-lifecycle-menu.tsx');

test('Linked records show hydrated title/summary instead of internal record ID', () => {
  assert.match(relations, /hydrate: direction === 'source' \? 'target' : 'source'/);
  assert.match(relations, /sourceRecord\?: RelatedRecord; targetRecord\?: RelatedRecord/);
  assert.match(relations, /record\?\.name, record\?\.summary, record\?\.title/);
  assert.match(relations, /normalized !== id/);
  assert.match(relations, /!\/\^rec_/);
  assert.match(relations, /return '名称暂不可用'/);
  assert.match(relations, /outgoingDirection \? edge\.targetRecord : edge\.sourceRecord/);
  assert.match(relations, /\{title\}/);
  assert.doesNotMatch(relations, /\{title \|\| target\.recordId\}/);
  assert.match(relations, /model\.route \+ '\/' \+ encodeURIComponent\(target\.recordId\)/);
});

test('Goal and Habit lifecycle operations are only in a separate menu with confirmation', () => {
  assert.match(actions, /export function lifecycleOptions/);
  assert.match(actions, /export function RecordLifecycleMenu/);
  assert.match(actions, /<RecordActionMenu/);
  assert.match(read('./src/components/ui/record-action-menu.tsx'),/aria-expanded=/);
  assert.match(actions, /window\.confirm/);
  assert.match(actions, /onAction\(action\.key\)/);
  assert.match(actions, /label=\{\`更多操作：\$\{recordName\}\`\}/);
  assert.match(domain, /<RecordLifecycleMenu model=\{modelKey\}/);
  assert.match(relations, /<RecordLifecycleMenu model=\{modelKey\}/);
  assert.doesNotMatch(domain, /onClick=\{\(\) => void action\(record,'abandon'\)\}/);
  assert.doesNotMatch(domain, /onClick=\{\(\) => void action\(record,'achieve'\)\}/);
  assert.doesNotMatch(domain, /onClick=\{\(\) => void action\(record,'end'\)\}/);
  assert.match(domain, /今天打卡/);
  assert.match(relations, /当前状态：/);
});

test('No extra model data writes or unbounded queries for relation titles', () => {
  assert.match(relations, /sourceRecord\?: RelatedRecord; targetRecord\?: RelatedRecord/);
  assert.doesNotMatch(relations, /Promise\.all\(outgoing\.map\(/);
  assert.match(relations, /limit: '20'/);
});
test('candidate picker supports Wish title and does not expose raw IDs as labels', () => {
  assert.match(relations, /type Candidate = RelatedRecord & \{ id: string \}/);
  assert.match(relations, /item\.name \|\| item\.summary \|\| item\.title \|\| '名称暂不可用'/);
  assert.match(relations, /const values = \[label, record\?\.name, record\?\.summary, record\?\.title/);
});

test('Activity detail description folds at three lines and expands into bounded scrolling', () => {
  assert.match(relations, /function CollapsibleDescription/);
  assert.match(relations, /element\.scrollHeight > 61/);
  assert.match(relations, /max-h-\[60px\] overflow-hidden/);
  assert.match(relations, /max-h-64 overflow-y-auto/);
  assert.match(relations, /aria-expanded=\{expanded\}/);
  assert.match(relations, /展开全文/);
  assert.match(relations, /收起说明/);
  assert.match(relations, /<CollapsibleDescription key=\{record\.id\}/);
});

test('Activity overview orders linked business dates with toggle and today divider', () => {
  assert.match(relations, /type OverviewOrder = 'asc' \| 'desc'/);
  assert.match(relations, /useState<OverviewOrder>\('asc'\)/);
  assert.match(relations, /aria-label="概览时间顺序"/);
  assert.match(relations, /<option value="asc">正序/);
  assert.match(relations, /<option value="desc">倒序/);
  assert.match(relations, /record\.when\?\.start/);
  assert.match(relations, /record\.dueDate/);
  assert.match(relations, /record\.anchorDate/);
  assert.match(relations, /dateInFamilyZone\(new Date\(\), timezone\)/);
  assert.match(relations, /left\.dateInfo\.sortKey\.localeCompare\(right\.dateInfo\.sortKey\)/);
  assert.match(relations, /left\[1\]\.anchorDate\.localeCompare\(right\[1\]\.anchorDate\)/);
  assert.match(relations, /role="separator"/);
  assert.match(relations, /今天 · \{today\}/);
  assert.match(relations, /mode === 'page' && modelKey === 'activity' && tab === 'overview'/);
});

test('Existing relation picker retains cross-search and cross-model checkbox selection', () => {
  assert.match(relations, /type SelectedCandidate = \{ modelKey: string; candidate: Candidate \}/);
  assert.match(relations, /candidateKey = \(modelKey: string, recordId: string\)/);
  assert.match(relations, /setSelectedCandidates\(list =>/);
  assert.match(relations, /function toggleCandidate/);
  assert.match(relations, /function selectAllVisible/);
  assert.match(relations, /全选已显示/);
  assert.match(relations, /已选择 \{selectedCandidates\.length\} 项/);
  assert.match(relations, /关联 ' \+ selectedCandidates\.length \+ ' 项'/);
  assert.match(relations, /checked=\{selected \|\| linked\}/);
  assert.match(relations, /已关联/);
  assert.match(relations, /setLinkedInPicker/);
  assert.match(relations, /candidateRequest\.current \+= 1/);
  assert.match(relations, /requestId !== candidateRequest\.current/);
  assert.match(relations, /page: \{ limit: 30/);
});

test('Search result dates distinguish same-name events and tasks in family timezone', () => {
  assert.match(relations, /function candidateDateLabel/);
  assert.match(relations, /relatedTimelineDate\(modelKey, candidate, timezone, today\)/);
  assert.match(relations, /candidate\.when\?\.kind === 'instant'/);
  assert.match(relations, /date\.sortKey\.slice\(11, 16\)/);
  assert.match(relations, /if \(modelKey === 'task'\) return '截止 ' \+ date\.date/);
  assert.match(relations, /candidateDateLabel\(selectedModel, item, timezone\)/);
  assert.match(relations, /\{date\}/);
});

test('Multiple links use bounded atomic native batch and preserve uncommitted items on error', () => {
  assert.match(relations, /async function linkSelected/);
  assert.match(relations, /offset \+= 20/);
  assert.match(relations, /atomicConsistency: true/);
  assert.match(relations, /operation: 'relation_create', predicate: 'relates_to'/);
  assert.match(relations, /target: ref\(item\.modelKey, item\.candidate\.id\)/);
  assert.match(relations, /catch \(cause\) \{ failure = cause; break; \}/);
  assert.match(relations, /选择已保留，可重试/);
  assert.doesNotMatch(relations, /async function link\(candidate: Candidate\)/);
});
