import { useListReturn } from '../lib/use-list-return';
import { controlClass, textareaClass } from '../components/ui/form-control';
import { RecordRow, RecordMark } from '../components/ui/record-presentation';
import { RecordActionMenu } from '../components/ui/record-action-menu';
import { FilterPanel } from '../components/ui/filter-panel';
import { useCursorList } from '../lib/use-cursor-list';
import { CursorListFooter } from '../components/ui/cursor-list-footer';
import { ListState } from '../components/ui/list-state';
import { isAuthorityError } from '../lib/list-authority';
import { RefreshButton } from '../components/ui/refresh-button';
import { FormDrawer } from '../components/ui/form-drawer';
import { SegmentedControl } from '../components/ui/view-switch';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useMatch } from 'react-router-dom';
import { CalendarDays, Check, Clock3, Gift, Minus, Plus, Search, SlidersHorizontal, Target, Trash2, X } from 'lucide-react';
import { RecordTitleField } from '../components/record-title-field';
import { RecordLifecycleMenu, ACTIVITY_STATUS_OPTIONS, activityInitialAction, type ActivityStatus, type LifecycleStatus } from '../components/record-lifecycle-menu';
import { useHousehold } from '../components/household-provider';
import { ContainerRelations } from '../components/container-relations';
import { RecordIconMark, emptyIconDraft, iconDraftFor, presentationToSave, type IconModel, type RecordIcon, type RecordIconDraft } from '../components/record-icon';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { PageHeader } from '../components/ui/page-header';
import { showScrollbarWhileScrolling } from '../components/ui/modal-behavior';
import { useModalScrollLock } from '../lib/modal-scroll';
import { apiRequest } from '../lib/api-client';
import { householdErrorMessage } from '../lib/user-facing-error';
import { queryModelRecords, type CanonicalQuery, type CanonicalQueryFilter } from '../lib/canonical-query';

export type ModelKey = 'activity' | 'goal' | 'anniversary' | 'habit';
type Status = LifecycleStatus;
export type DomainRecord = {
  id: string; spaceId: string; version: number; name: string; description?: string | null; createdAt?: string;
  presentation?: { icon?: RecordIcon | null }; status?: Status;
  attendeePersonIds?: string[]; subjectPersonIds?: string[]; personIds?: string[];
  startDate?: string | null; endDate?: string | null; targetDate?: string | null;
  subjectPersonId?: string; intervalDays?: number;
  month?: number; day?: number; year?: number | null;
  lastCheckInDate?: string | null;
  computed?: { checkIn?: { today: string; streakDays: number; checkedInToday: boolean } };
};
export type Draft = {
  name: string; description: string; icon: RecordIconDraft; initialStatus: ActivityStatus;
  personIds: string[]; subjectPersonId: string; intervalDays: number;
  startDate: string; endDate: string; targetDate: string;
  month: string; day: string; year: string;
};
type HistoryItem = { id: string; checkedOn?: string; checkedOnDate?: string; recordedByNameSnapshot?: string };
const settings = {
  activity: { title: '活动', icon: CalendarDays, people: '参与人员' },
  goal: { title: '目标', icon: Target, people: '目标相关成员' },
  anniversary: { title: '纪念日', icon: Gift, people: '相关成员' },
  habit: { title: '习惯', icon: Clock3, people: '习惯所属人' },
} as const;
const statusText: Record<Status, string> = {
  planned: '未开始', completed: '已完成', cancelled: '已取消', active: '进行中', paused: '已暂停', achieved: '已达成', abandoned: '已放弃', ended: '已结束',
};
const inputClass = controlClass;
const field = 'space-y-1.5 text-sm font-medium text-stone-700';
const blank = (): Draft => ({
  name: '', description: '', icon: emptyIconDraft(), initialStatus: 'active', personIds: [], subjectPersonId: '',
  intervalDays: 1, startDate: '', endDate: '', targetDate: '', month: '', day: '', year: '',
});
export function draftFor(record: DomainRecord, key: ModelKey): Draft {
  return {
    name: record.name, description: record.description ?? '', icon: iconDraftFor(record.presentation?.icon), initialStatus: 'active',
    personIds: key === 'activity' ? record.attendeePersonIds ?? [] : key === 'goal' ? record.subjectPersonIds ?? [] : record.personIds ?? [],
    subjectPersonId: record.subjectPersonId ?? '', intervalDays: record.intervalDays ?? 1,
    startDate: record.startDate ?? '', endDate: record.endDate ?? '', targetDate: record.targetDate ?? '',
    month: record.month ? String(record.month) : '', day: record.day ? String(record.day) : '',
    year: record.year ? String(record.year) : '',
  };
}
export function validateAnniversary(month: number, day: number, year: number | null): boolean {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > 31) return false;
  if (year !== null && (!Number.isInteger(year) || year < 1 || year > 9999)) return false;
  // An unspecified original year must still allow February 29.
  const validationYear = year ?? 2024;
  const date = new Date(Date.UTC(validationYear, month - 1, day));
  return date.getUTCFullYear() === validationYear && date.getUTCMonth() + 1 === month && date.getUTCDate() === day;
}
export function payloadFor(key: ModelKey, draft: Draft, editing: boolean): Record<string, unknown> {
  if (!draft.name.trim()) throw new Error('请输入名称');
  const common = { name: draft.name.trim(), description: draft.description.trim() || null };
  if (key === 'activity') {
    if (draft.startDate && draft.endDate && draft.endDate < draft.startDate) throw new Error('结束日期不能早于开始日期');
    return { ...common, attendeePersonIds: draft.personIds, startDate: draft.startDate || null, endDate: draft.endDate || null };
  }
  if (key === 'goal') return { ...common, subjectPersonIds: draft.personIds, startDate: draft.startDate || null, targetDate: draft.targetDate || null };
  if (key === 'habit') {
    if (editing) return common; // Both interval and owner are immutable.
    if (!draft.subjectPersonId) throw new Error('请选择习惯所属人');
    if (!Number.isInteger(draft.intervalDays) || draft.intervalDays < 1 || draft.intervalDays > 365) throw new Error('打卡间隔必须为 1–365 天');
    return { ...common, subjectPersonId: draft.subjectPersonId, intervalDays: draft.intervalDays };
  }
  const month = Number(draft.month), day = Number(draft.day);
  const year = draft.year === '' ? null : Number(draft.year);
  if (!validateAnniversary(month, day, year)) throw new Error('请输入有效的纪念日（2月29日仅适用于闰年）');
  return { ...common, month, day, year, personIds: draft.personIds };
}
function message(error: unknown): string {
  return householdErrorMessage(error, '操作失败，请稍后再试。');
}
function url(spaceId: string, key: ModelKey, recordId?: string): string {
  return `/api/lifespace/core/v1/spaces/${encodeURIComponent(spaceId)}/models/${key}/records${recordId ? '/' + encodeURIComponent(recordId) : ''}`;
}
export function stepAnniversaryYear(value: string, step: -1 | 1, currentYear = new Date().getFullYear()): string {
  // A blank optional year must start at the current year, not at 1.
  return value ? String(Math.max(1, Math.min(9999, Number(value) + step))) : String(currentYear);
}
function activityQuery(search: string, personId: string, status: ActivityStatus, cursor: string | null): CanonicalQuery {
  const filters: CanonicalQueryFilter[] = [{ field: 'status', op: 'eq', value: status }];
  if (personId) filters.push({ field: 'attendeePersonIds', op: 'contains', value: personId });
  return {
    ...(search ? { search: { text: search } } : {}),
    ...(filters.length ? { filter: filters.length === 1 ? filters[0] : { and: filters } } : {}),
    sort: [{ field: 'createdAt', direction: 'desc' }],
    page: { limit: 20, ...(cursor ? { cursor } : {}) },
  };
}
function memberNames(ids: string[], names: Map<string, string>) {
  return ids.map(id => names.get(id) ?? '家庭成员').join('、');
}

export function DomainPage({ modelKey }: { modelKey: ModelKey }) {
  const navigate = useNavigate();
  const recordId=useMatch(`/${modelKey==='activity'?'activities':modelKey==='goal'?'goals':modelKey==='habit'?'habits':'anniversaries'}/:recordId`)?.params.recordId;
  const detailMode = Boolean(recordId && modelKey !== 'anniversary');
  const { currentFamily, members, user, loading: householdLoading } = useHousehold();
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [statusFilter, setStatusFilter] = useState<Status>('active');
  const [activityFilterOpen, setActivityFilterOpen] = useState(false);
  const [activitySearchInput, setActivitySearchInput] = useState('');
  const [activitySearch, setActivitySearch] = useState('');
  const [activityPerson, setActivityPerson] = useState('');
  const [activityStatus, setActivityStatus] = useState<ActivityStatus>('active');
  const [editing, setEditing] = useState<DomainRecord | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [historyFor, setHistoryFor] = useState<DomainRecord | null>(null);
  const [historyInlineOpen, setHistoryInlineOpen] = useState(false);
  const [containerFor, setContainerFor] = useState<DomainRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const historyGeneration=useRef(0);
  useEffect(()=>()=>{historyGeneration.current++;},[]);
  useModalScrollLock(Boolean(historyFor));
  const myPersonId = members.find(member => member.userId === user?.id)?.personId;
  const canCreate = Boolean(currentFamily && currentFamily.role !== 'viewer');
  const names = useMemo(() => new Map(members.filter(m => m.personId).map(m => [m.personId!, m.displayName || '家庭成员'])), [members]);
  const spec = settings[modelKey];
  const Icon = spec.icon;
  const listPath = modelKey === 'activity' ? '/activities' : modelKey === 'goal' ? '/goals' : modelKey === 'habit' ? '/habits' : '/anniversaries';
  const openDetail = (record: DomainRecord) => {captureList();navigate(`${listPath}/${encodeURIComponent(record.id)}`);};
  const activityFiltersActive = Boolean(activitySearchInput.trim() || activityPerson || activityStatus !== 'active');
  useEffect(() => {
    const timer = window.setTimeout(() => setActivitySearch(activitySearchInput.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [activitySearchInput]);

  const list=useCursorList<DomainRecord,string>({queryKey:JSON.stringify([currentFamily?.id,currentFamily?.timezone,modelKey,statusFilter,activitySearch,activityPerson,activityStatus]),revision:refresh,enabled:!!currentFamily&&!detailMode,authorityError:isAuthorityError,errorMessage:message,load:cursor=>modelKey==='activity'?queryModelRecords<DomainRecord>(currentFamily!.id,'activity',activityQuery(activitySearch,activityPerson,activityStatus,cursor)):queryModelRecords<DomainRecord>(currentFamily!.id,modelKey,{...(modelKey==='goal'||modelKey==='habit'?{filter:{field:'status',op:'eq',value:statusFilter}}:{}),sort:modelKey==='anniversary'?[{field:'month',direction:'asc'},{field:'day',direction:'asc'}]:modelKey==='goal'?[{field:'targetDate',direction:'asc'}]:[{field:'name',direction:'asc'}],page:{limit:20,cursor}})});
  const records=list.items,loading=!list.loaded||list.loading;
  const visible=records;
  const captureList=useListReturn(recordId,list.loaded&&!list.loading,JSON.stringify([user?.id,currentFamily?.id,modelKey]));
  useEffect(()=>{historyGeneration.current++;setHistoryFor(null);setHistoryInlineOpen(false);setHistory([]);setHistoryCursor(null);setHistoryLoading(false);setHistoryError('');setDraft(null);setEditing(null);},[recordId]);
  useEffect(() => {
    if (!detailMode || !recordId || !currentFamily) { setContainerFor(null); setDetailLoading(false); return; }
    let cancelled = false;
    setContainerFor(old=>old?.id===recordId?old:null); setDetailError(''); setDetailLoading(true);
    void apiRequest<DomainRecord>(url(currentFamily.id, modelKey, recordId))
      .then(record => { if (!cancelled) setContainerFor(record); })
      .catch(cause => { if (!cancelled) {if(isAuthorityError(cause))setContainerFor(null);setDetailError(message(cause));} })
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true; };
  }, [currentFamily?.id, recordId, modelKey, detailMode, refresh]);
  useEffect(() => { setEditing(null); setDraft(null); historyGeneration.current++; setHistoryFor(null); setHistoryInlineOpen(false); setContainerFor(null); setStatusFilter('active'); setActivitySearchInput(''); setActivitySearch(''); setActivityPerson(''); setActivityStatus('active'); setActivityFilterOpen(false); }, [currentFamily?.id, modelKey]);

  function newRecord() {
    const next = blank();
    next.subjectPersonId = myPersonId ?? '';
    setEditing(null); setDraft(next); setError('');
  }
  function edit(record: DomainRecord) {
    if (!canManage(record)) return;
    setEditing(record); setDraft(draftFor(record, modelKey)); setError('');
  }
  function canManage(record: DomainRecord) {
    return canCreate && (modelKey !== 'habit' || Boolean(myPersonId && myPersonId === record.subjectPersonId));
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentFamily || !draft || !canCreate || (editing && !canManage(editing))) return;
    setBusy(true); setError('');
    try {
      const value = payloadFor(modelKey, draft, Boolean(editing));
      const presentation = await presentationToSave(currentFamily.id, modelKey as IconModel, draft.icon, editing?.presentation?.icon);
      const wasCreating = !editing;
      const saved = await apiRequest<DomainRecord>(url(currentFamily.id, modelKey, editing?.id), {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({ ...value, ...presentation, ...(editing ? { version: editing.version } : {}) }),
      });
      setDraft(null); setEditing(null);
      if (wasCreating && modelKey === 'activity' && saved?.id) {
        const initial = activityInitialAction(draft.initialStatus);
        if(initial) {
          try {
            await apiRequest(`${url(currentFamily.id, modelKey, saved.id)}/actions/${initial}`, {
              method:'POST', body: JSON.stringify({version:saved.version}),
            });
          } catch {
            // The record has already been created. Do not retry creation.
            window.alert('活动已创建，但初始状态设置未确认，请在详情中检查并调整。');
          }
        }
      }
      setRefresh(v => v + 1);
      if (wasCreating && modelKey !== 'anniversary' && saved?.id) {captureList();navigate(`${listPath}/${encodeURIComponent(saved.id)}`);}
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  async function remove(record: DomainRecord) {
    if (!currentFamily || !canManage(record) || !window.confirm(`删除“${record.name}”？`)) return;
    setBusy(true); setError('');
    try {
      await apiRequest(url(currentFamily.id, modelKey, record.id), { method: 'DELETE', body: JSON.stringify({ version: record.version }) });
      setDraft(null); setEditing(null); setRefresh(v => v + 1);
      if (detailMode) navigate(`/${modelKey === 'activity' ? 'activities' : modelKey === 'goal' ? 'goals' : 'habits'}`);
    } catch (cause) { setError(message(cause)); } finally { setBusy(false); }
  }
  async function action(record: DomainRecord, key: string) {
    if (!currentFamily || !canManage(record) || busy) return;
    setBusy(true); setError('');
    try {
      await apiRequest(`${url(currentFamily.id, modelKey, record.id)}/actions/${key}`, {
        method: 'POST', body: JSON.stringify({ version: record.version }),
      });
      setRefresh(v => v + 1);
    } catch (cause) { setError(message(cause)); } finally { setBusy(false); }
  }
  async function loadHistory(record: DomainRecord, cursor: string | null, append: boolean) {
    if(!currentFamily||(append&&historyLoading))return;
    const generation=++historyGeneration.current;
    setHistoryLoading(true);setHistoryError('');
    try{
      const p=new URLSearchParams({limit:'20'});if(cursor)p.set('cursor',cursor);
      const result=await apiRequest<{items:HistoryItem[];nextCursor:string|null}>(`${url(currentFamily.id,'habit',record.id)}/check-ins?${p}`);
      if(generation!==historyGeneration.current)return;
      setHistory(existing=>append?[...existing,...result.items.filter(item=>!existing.some(old=>old.id===item.id))]:result.items);
      setHistoryCursor(result.nextCursor);
    }catch(cause){if(generation===historyGeneration.current){if(isAuthorityError(cause)){setHistory([]);setHistoryCursor(null);}setHistoryError(message(cause));}}
    finally{if(generation===historyGeneration.current)setHistoryLoading(false);}
  }
  if (householdLoading) return <Card className="p-8 text-sm text-stone-500">正在加载家庭信息…</Card>;
  return <div className="space-y-4">
    {!detailMode ? <PageHeader title={spec.title} mobileActions={<>
      {modelKey === 'activity' ? <Button variant="secondary" size="icon" className="size-10"
        onClick={() => setActivityFilterOpen(value => !value)} aria-expanded={activityFilterOpen} aria-controls="activity-search-filters"
        aria-label={activityFiltersActive ? '搜索与筛选（已启用）' : '搜索与筛选'} title="搜索与筛选">
        <SlidersHorizontal className="size-4" />
      </Button> : null}
      {canCreate ? <Button variant="primary" size="icon" className="size-10"
        onClick={newRecord} aria-label={`新建${spec.title}`} title={`新建${spec.title}`}>
        <Plus className="size-4" /></Button> : null}
    </>}>
      {modelKey === 'activity' ? <Button variant="secondary" onClick={() => setActivityFilterOpen(value => !value)}>
        <SlidersHorizontal className="size-4" /> 搜索与筛选{activityFiltersActive ? ' · 已筛选' : ''}
      </Button> : null}
      {canCreate ? <Button variant="primary" onClick={newRecord}><Plus className="size-4" /> 新建{spec.title}</Button> : null}
    </PageHeader> : <PageHeader title={spec.title+'详情'} mobileBackTo={listPath}><Button variant="ghost" onClick={()=>navigate(listPath)}>返回{spec.title}</Button></PageHeader>}
    {!detailMode&&currentFamily&&<div className="flex items-center justify-between gap-3"><div className="min-w-0">{!detailMode && modelKey === 'activity' ? <SegmentedControl label="活动状态" value={activityStatus} options={ACTIVITY_STATUS_OPTIONS.map(({key,label})=>({value:key,label}))} onChange={setActivityStatus}/> : null}{!detailMode && (modelKey === 'goal' || modelKey === 'habit') ? <SegmentedControl label="记录状态" value={statusFilter} options={(['active','paused',...(modelKey === 'goal' ? ['achieved','abandoned'] : ['ended'])] as Status[]).map(key=>({value:key,label:statusText[key]}))} onChange={setStatusFilter}/> : null}</div><RefreshButton loading={loading||list.more} disabled={busy||!!draft} onRefresh={()=>setRefresh(v=>v+1)}/></div>}
    {!detailMode && modelKey === 'activity' && activityFilterOpen ? <FilterPanel id="activity-search-filters" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end">
      <label className={field}>搜索活动
        <span className="relative block"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-stone-400" />
          <input type="search" aria-label="搜索活动" placeholder="搜索活动名称或说明" className={`${inputClass} pl-9`} value={activitySearchInput}
            onChange={event => setActivitySearchInput(event.target.value)} /></span>
      </label>
      <label className={field}>参与成员
        <select className={inputClass} value={activityPerson} onChange={event => setActivityPerson(event.target.value)}>
          <option value="">全部成员</option>{members.filter(item => item.personId).map(item => <option key={item.personId} value={item.personId}>{item.displayName}</option>)}
        </select>
      </label>
      <p className="text-xs text-stone-500 sm:self-end">“当前”包含尚未排期、或日期范围覆盖今天的活动；需要明确结束时可切换“已结束”查看历史。</p>
      {activityFiltersActive ? <button type="button" className="w-fit text-xs text-emerald-700 hover:underline" onClick={() => { setActivitySearchInput(''); setActivitySearch(''); setActivityPerson(''); setActivityStatus('active'); }}>清除筛选</button> : null}
    </FilterPanel> : null}
    {error ? <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}
    {!detailMode&&currentFamily&&<ListState loading={!list.loaded} error={list.error} retry={()=>setRefresh(v=>v+1)}/>}
    {detailMode ? !currentFamily ? <Card className="p-6 text-sm text-stone-500">请先选择家庭。</Card>
      : detailLoading&&containerFor?.id!==recordId ? <Card className="p-6 text-sm text-stone-500">正在加载详情…</Card>
      : !containerFor||containerFor.id!==recordId ? <Card className="p-6 text-sm text-stone-500">{detailError || '记录不存在或没有查看权限。'} <button className="ml-2 text-emerald-700" onClick={() => navigate(listPath)}>返回{spec.title}</button></Card>
      : <div className="space-y-5">
        <ContainerRelations key={`${currentFamily.id}:${modelKey}:${containerFor.id}`}
          spaceId={currentFamily.id} modelKey={modelKey as 'activity'|'goal'|'habit'} record={containerFor} timezone={currentFamily.timezone}
          writable={canManage(containerFor)} participants={memberNames(containerFor.attendeePersonIds ?? containerFor.subjectPersonIds ?? (containerFor.subjectPersonId ? [containerFor.subjectPersonId] : []), names)}
          onEdit={() => edit(containerFor)} mode="page" status={containerFor.status}
          lifecycleBusy={busy} onLifecycleAction={key => void action(containerFor,key)} />
        {modelKey === 'habit' && <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="font-semibold">打卡记录</h2><p className="text-xs text-stone-500">最近打卡日期（按时间排序）</p></div>
            {canManage(containerFor) && containerFor.status === 'active' ? <Button variant="primary"
              disabled={busy || containerFor.computed?.checkIn?.checkedInToday} onClick={() => void action(containerFor,'check-in')}>
              <Check className="size-4"/>{containerFor.computed?.checkIn?.checkedInToday ? '今天已打卡' : '今天打卡'}</Button> : null}
          </div>
          {containerFor.computed?.checkIn ? <p className="my-3 text-sm text-stone-600">当前连续 {containerFor.computed.checkIn.streakDays} 天</p> : null}
          <Button variant="secondary" onClick={() => {
            setHistoryInlineOpen(open => !open);
            if (!historyInlineOpen) { setHistory([]); setHistoryCursor(null); void loadHistory(containerFor, null, false); }
          }}>{historyInlineOpen ? '收起打卡记录' : '查看打卡记录'}</Button>
          {historyInlineOpen ? <div className="mt-4 space-y-2 border-t border-stone-100 pt-3">
            {historyLoading && !history.length ? <p className="text-sm text-stone-500">正在加载打卡记录…</p> : null}
            {historyError ? <p role="alert" className="text-sm text-rose-700">{historyError}</p> : null}
            {history.map(entry => <div key={entry.id} className="flex justify-between rounded-xl bg-stone-50 px-3 py-2 text-sm">
              <span>{entry.checkedOn ?? entry.checkedOnDate ?? '未知日期'}</span>
              <span className="text-stone-500">{entry.recordedByNameSnapshot ?? ''}</span>
            </div>)}
            {!history.length && !historyLoading && !historyError ? <p className="text-sm text-stone-500">暂时没有打卡记录。</p> : null}
            {historyCursor ? <Button variant="secondary" disabled={historyLoading}
              onClick={() => void loadHistory(containerFor, historyCursor, true)}>加载更多打卡记录</Button> : null}
          </div> : null}
        </div>}

      </div>
    : !currentFamily ? <Card className="p-6 text-sm text-stone-500">请先选择家庭。</Card>
      : !list.loaded||(!visible.length&&!!list.error) ? null
      : !visible.length ? <Card className="p-8 text-center text-sm text-stone-500">{modelKey === 'activity' && activityFiltersActive ? '没有找到符合条件的活动。' : modelKey === 'goal' || modelKey === 'habit' ? `暂无${statusText[statusFilter]}的${spec.title}` : `还没有${spec.title}记录。`}</Card>
      : modelKey === 'activity' ? <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm divide-y divide-stone-100">
        {visible.map(record=><RecordRow key={record.id} icon={record.presentation?.icon?<RecordIconMark icon={record.presentation.icon} spaceId={currentFamily.id} modelKey="activity" recordId={record.id}/>:<CalendarDays className="size-5"/>} title={record.name} meta={<>{record.status?statusText[record.status]+' · ':''}{record.startDate||record.endDate?`${record.startDate||'开始时间待定'} → ${record.endDate||'结束时间待定'}`:'日期待定'}{record.attendeePersonIds?.length?' · '+memberNames(record.attendeePersonIds,names):''}</>} onOpen={()=>openDetail(record)} actions={canManage(record)?<RecordActionMenu label={'更多操作：'+record.name} disabled={busy} actions={[{key:'edit',label:'编辑',run:()=>edit(record)}]}/>:undefined}/>)}
      </div> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map(record => <Card key={record.id} className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <RecordMark>
              {record.presentation?.icon ? <RecordIconMark icon={record.presentation.icon} spaceId={currentFamily.id} modelKey={modelKey as IconModel} recordId={record.id} /> : <Icon className="size-5" />}
            </RecordMark>
            <div className="min-w-0 flex-1">
              <h2 className="break-words font-semibold text-stone-900">{record.name}</h2>
              {record.status ? <span className="mt-1 inline-block rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">{statusText[record.status]}</span> : null}
            </div>
          </div>
          {record.description ? <p className="line-clamp-2 text-sm text-stone-500">{record.description}</p> : null}
          {modelKey === 'anniversary' ? <p className="text-sm text-violet-700">{record.month}月{record.day}日{record.year ? ` · ${record.year} 年` : ''}</p>
            : modelKey === 'habit' ? <>
              <p className="text-sm text-stone-600">所属人：{record.subjectPersonId ? names.get(record.subjectPersonId) ?? '家庭成员' : '未关联'}</p>
              <p className="text-sm text-stone-600">每 {record.intervalDays ?? 1} 天打卡 · 连续 {record.computed?.checkIn?.streakDays ?? 0} 天</p>
            </> : <p className="text-sm text-stone-500">{record.startDate || '未设开始日'} → {record.targetDate || '未设目标日'}</p>}
          {modelKey !== 'habit' && memberNames(modelKey === 'goal' ? record.subjectPersonIds ?? [] : record.personIds ?? [], names) ?
            <p className="text-xs text-stone-500">{memberNames(modelKey === 'goal' ? record.subjectPersonIds ?? [] : record.personIds ?? [], names)}</p> : null}
          <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-3">
            {modelKey !== 'anniversary' ? <Button variant="secondary" onClick={() => openDetail(record)}>查看内容</Button> : null}
             {modelKey === 'habit' ? <Button variant="secondary" onClick={() => { setHistoryFor(record); setHistory([]); setHistoryCursor(null); void loadHistory(record, null, false); }}>打卡历史</Button> : null}
            {canManage(record) && modelKey === 'anniversary' ? <Button variant="secondary" onClick={() => edit(record)}>编辑</Button> : null}
            {canManage(record) && modelKey === 'habit' && record.status === 'active' ?
              <Button variant="primary" disabled={busy || record.computed?.checkIn?.checkedInToday} onClick={() => void action(record,'check-in')}>
                <Check className="size-4" />{record.computed?.checkIn?.checkedInToday ? '今日已打卡' : '今天打卡'}
              </Button> : null}
            {canManage(record) && (modelKey === 'goal' || modelKey === 'habit') && record.status ?
              <RecordLifecycleMenu model={modelKey} status={record.status} recordName={record.name}
                disabled={busy} onEdit={() => edit(record)} onAction={key => void action(record,key)} /> : null}
            {!canManage(record) && modelKey === 'habit' ? <span className="text-xs text-stone-400">仅所属人可管理及打卡</span> : null}
          </div>
        </Card>)}
      </div>}
    {!detailMode&&currentFamily&&<CursorListFooter loaded={list.loaded&&!list.error&&(records.length>0||list.cursor!==null)} hasMore={list.cursor!==null} loading={list.more} error={list.moreError} enabled={!list.loading&&!busy&&!draft} onMore={()=>void list.loadMore()}/>}
    {draft && currentFamily ? <DomainEditor modelKey={modelKey} spaceId={currentFamily.id} draft={draft} editing={editing}
      members={members} busy={busy} canWrite={canCreate && (!editing || canManage(editing))} setDraft={setDraft}
      onClose={()=>setDraft(null)} onSave={save} onDelete={editing && canManage(editing) ? () => void remove(editing) : undefined}/> : null}

    {historyFor && currentFamily ? <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/45 sm:items-center sm:p-6" role="presentation"
      onMouseDown={e => { if (e.target === e.currentTarget) {historyGeneration.current++;setHistoryLoading(false);setHistoryFor(null);} }}>
      <div role="dialog" aria-modal="true" aria-label="打卡历史" className="max-h-[85dvh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
        <div className="flex items-center justify-between"><h2 className="font-semibold">{historyFor.name} · 打卡历史</h2>
          <Button variant="ghost" size="icon" onClick={() => {historyGeneration.current++;setHistoryLoading(false);setHistoryFor(null);}} aria-label="关闭"><X className="size-4" /></Button></div>
        {historyError ? <p role="alert" className="text-sm text-red-600">{historyError}</p> : null}
        {history.map(entry => <div key={entry.id} className="rounded-xl bg-stone-50 p-3 text-sm">{entry.checkedOn ?? entry.checkedOnDate ?? '日期未知'} {entry.recordedByNameSnapshot ? ' · ' + entry.recordedByNameSnapshot : ''}</div>)}
        {!history.length && !historyLoading && !historyError ? <p className="text-sm text-stone-500">暂无打卡记录</p> : null}
        {historyCursor ? <Button variant="secondary" disabled={historyLoading} onClick={() => void loadHistory(historyFor, historyCursor, true)}>加载更多</Button> : null}
      </div>
    </div> : null}
  </div>;
}

/** Shared domain record form; container references use the same fields and validation. */
export function DomainEditor({modelKey,spaceId,draft,editing,members,busy,canWrite,setDraft,onClose,onSave,onDelete,error}: {
  modelKey:ModelKey;spaceId:string;draft:Draft;editing:DomainRecord|null;members:ReturnType<typeof useHousehold>['members'];
  busy:boolean;canWrite:boolean;setDraft:import('react').Dispatch<import('react').SetStateAction<Draft|null>>;onClose:()=>void;
  onSave:(event:FormEvent<HTMLFormElement>)=>void;onDelete?:()=>void;error?:string;
}) {
  const spec=settings[modelKey];
  return <FormDrawer title={(editing?(canWrite?'编辑':'查看'):'新建')+spec.title} busy={busy} onClose={onClose} onSubmit={onSave} footer={<div className="flex flex-wrap items-center justify-end gap-2">
    {error ? <p role="alert" className="w-full text-sm text-red-700">{error}</p> : null}
    {onDelete && canWrite ? <Button type="button" variant="ghost" disabled={busy} onClick={onDelete}><Trash2 className="size-4" /> 删除</Button> : null}
    <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>{canWrite?'取消':'关闭'}</Button>
    {canWrite?<Button type="submit" variant="primary" disabled={busy}>{busy?'正在保存…':'保存'}</Button>:null}
  </div>}><fieldset disabled={busy || !canWrite} className="min-w-0 space-y-4">
        <RecordTitleField label="名称 *" icon={draft.icon} onIconChange={icon => setDraft(d => d ? { ...d, icon } : d)}
          spaceId={spaceId} modelKey={modelKey as IconModel} recordId={editing?.id} original={editing?.presentation?.icon} disabled={busy || !canWrite}>
          <input className={inputClass} required maxLength={150} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
        </RecordTitleField>
        <label className={`${field} block`}>说明<textarea value={draft.description} maxLength={5000} onChange={e => setDraft({ ...draft, description: e.target.value })}
          className={textareaClass} /></label>
        {modelKey === 'activity' && !editing ? <label className={`${field} block`}>初始状态
          <select className={inputClass} value={draft.initialStatus} onChange={e => setDraft({...draft, initialStatus:e.target.value as ActivityStatus})}>
            {ACTIVITY_STATUS_OPTIONS.map(({key,label}) => <option key={key} value={key}>{label}</option>)}
          </select></label> : null}
        {modelKey === 'habit' ? <>
          <label className={`${field} block`}>习惯所属人 *<select className={inputClass} required disabled={Boolean(editing)} value={draft.subjectPersonId}
            onChange={e => setDraft({ ...draft, subjectPersonId: e.target.value })}>
            <option value="">选择家庭成员</option>{members.filter(m => m.personId).map(m => <option key={m.personId} value={m.personId}>{m.displayName || '家庭成员'}</option>)}
          </select></label>
          <label className={`${field} block`}>打卡间隔（天）<input type="number" min={1} max={365} required className={inputClass}
            disabled={Boolean(editing)} value={draft.intervalDays} onChange={e => setDraft({ ...draft, intervalDays: Number(e.target.value) })} /></label>
          <p className="text-xs leading-5 text-stone-500">允许为别人创建习惯；创建后所属人和间隔不可修改，只有所属人可打卡和修改。若该成员未关联账号，暂时无法本人打卡。</p>
        </> : <>
          <fieldset className="space-y-2"><legend className="text-sm font-medium text-stone-700">{spec.people}</legend>
            <div className="grid grid-cols-2 gap-2">{members.filter(m => m.personId).map(m => <label key={m.personId} className="flex items-center gap-2 rounded-xl bg-stone-50 p-2 text-sm">
              <input type="checkbox" checked={draft.personIds.includes(m.personId!)} onChange={e => setDraft({ ...draft, personIds: e.target.checked ? [...draft.personIds, m.personId!] : draft.personIds.filter(id => id !== m.personId) })} />
              {m.displayName || '家庭成员'}</label>)}</div>
          </fieldset>
          {modelKey === 'anniversary' ? <div className="grid grid-cols-3 gap-2">
            {(['year','month','day'] as const).map(k => <label key={k} className={field}>{k === 'year' ? '年' : k === 'month' ? '月 *' : '日 *'}
              {k === 'year' ? <span className="relative block">
                <input type="number" inputMode="numeric" min={1} max={9999} className={`${inputClass} pr-[4.4rem] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
                  value={draft.year} onChange={e => setDraft({ ...draft, year: e.target.value })} />
                <span className="absolute inset-y-0 right-1 flex items-center gap-0.5">
                  <button type="button" aria-label="年减一" className="rounded p-1 text-stone-500 hover:bg-stone-100"
                    onClick={() => setDraft(d => d ? { ...d, year: stepAnniversaryYear(d.year, -1) } : d)}><Minus className="size-3.5" /></button>
                  <button type="button" aria-label="年加一" className="rounded p-1 text-stone-500 hover:bg-stone-100"
                    onClick={() => setDraft(d => d ? { ...d, year: stepAnniversaryYear(d.year, 1) } : d)}><Plus className="size-3.5" /></button>
                </span>
              </span> : <input type="number" className={inputClass} required min={1} max={k === 'month' ? 12 : 31}
                value={draft[k]} onChange={e => setDraft({ ...draft, [k]: e.target.value })} />}</label>)}
          </div> : <div className="grid grid-cols-2 gap-2">
            <label className={field}>开始日期<input type="date" className={inputClass} value={draft.startDate} onChange={e => setDraft({ ...draft, startDate: e.target.value })} /></label>
            <label className={field}>{modelKey === 'activity' ? '结束日期' : '目标日期'}<input type="date" className={inputClass}
              value={modelKey === 'activity' ? draft.endDate : draft.targetDate}
              onChange={e => setDraft({ ...draft, [modelKey === 'activity' ? 'endDate' : 'targetDate']: e.target.value })} /></label>
          </div>}
        </>}
  </fieldset></FormDrawer>;
}
