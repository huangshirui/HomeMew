import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Package, Plus, RefreshCw, Search, SlidersHorizontal, ChevronRight, Tags } from 'lucide-react';
import { useHousehold } from '../components/household-provider';
import { PageHeader } from '../components/ui/page-header';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { RecordEditorModal } from '../components/ui/record-editor-modal';
import { RecordTitleField } from '../components/record-title-field';
import { RecordContent } from '../components/record-content';
import { RecordIconMark, iconDraftFor, presentationToSave, type RecordIcon, type RecordIconDraft } from '../components/record-icon';
import { EncryptedProfileFields } from '../components/encrypted-profile-fields';
import { RecurrenceEditor, describeRule, validateRule, type Rule } from '../components/recurrence-editor';
import { apiRequest } from '../lib/api-client';
import { queryModelRecords, type CanonicalQuery, type CanonicalQueryPage, type CanonicalQueryFilter } from '../lib/canonical-query';
import { householdErrorMessage } from '../lib/user-facing-error';

type Model = 'managed_thing' | 'thing_type' | 'device_profile' | 'credential_profile' | 'online_account_profile' | 'maintenance_plan' | 'task';
type Row = { id: string; version: number; name?: string; description?: string | null; typeRef?: string; thingRef?: string; status?: string; key?: string; profileModelKey?: string | null; ownerPersonIds?: string[]; expiresOn?: string | null; presentation?: {icon:RecordIcon|null}; [key: string]: unknown };
type Field = { key: string; label: string; type?: 'date' | 'text' | 'boolean' | 'textarea'; required?: boolean; max?: number };
type ProfileModel = 'device_profile' | 'credential_profile' | 'online_account_profile';
const profiles: Record<ProfileModel,{label:string;fields:Field[]}> = {
  device_profile: { label: '设备档案', fields: [{key:'brand',label:'品牌'},{key:'model',label:'型号'},{key:'serialNumber',label:'序列号'},{key:'acquiredDate',label:'购入日期',type:'date'},{key:'warrantyExpiresOn',label:'保修到期日',type:'date'}] },
  credential_profile: { label: '证照档案', fields: [{key:'issuingAuthority',label:'签发机构'},{key:'issuingCountry',label:'签发国家或地区'},{key:'issuedOn',label:'签发日期',type:'date'},{key:'validFrom',label:'生效日期',type:'date'},{key:'permanentValidity',label:'永久有效',type:'boolean'}] },
  online_account_profile: { label: '互联网账号档案', fields: [{key:'provider',label:'服务提供商',required:true},{key:'accountIdentifier',label:'账号标识'},{key:'registeredOn',label:'注册日期',type:'date'}] },
};
function profileModel(value: unknown): ProfileModel | null { return typeof value === 'string' && Object.hasOwn(profiles,value) ? value as ProfileModel : null; }
const statuses: Record<string,string> = {active:'使用中',inactive:'停用',lost:'遗失',disposed:'已处置',retired:'已退役',paused:'暂停'};
const thingFields: Field[] = [{key:'name',label:'物品名称',required:true,max:150},{key:'description',label:'描述',type:'textarea',max:5000},{key:'expiresOn',label:'到期日期',type:'date'}];
const planFields: Field[] = [{key:'name',label:'维护名称',required:true,max:100},{key:'description',label:'维护说明',type:'textarea',max:5000},{key:'firstDueDate',label:'首次执行日期',type:'date'},{key:'endDate',label:'结束日期',type:'date'}];
const typeFields: Field[] = [{key:'key',label:'类型标识',required:true,max:63},{key:'name',label:'类型名称',required:true,max:100},{key:'description',label:'类型说明',type:'textarea',max:2000}];
const taskFields: Field[] = [{key:'name',label:'任务名称',required:true,max:100},{key:'description',label:'维护说明',type:'textarea',max:5000},{key:'dueDate',label:'截止日期',type:'date'}];
const input = 'h-10 min-w-0 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
const fieldLabel = 'block min-w-0 space-y-1.5 text-sm font-medium text-stone-700';
const path = (space: string,model: Model,id?:string) => '/api/lifespace/core/v1/spaces/'+encodeURIComponent(space)+'/models/'+model+'/records'+(id?'/'+encodeURIComponent(id):'');
const relation = (field:string,value:string):CanonicalQueryFilter => ({field,op:'contains',value});
async function all(space:string, model:Model, query:CanonicalQuery = {}):Promise<Row[]> {
  const items:Row[]=[]; let cursor:string|null=null;
  for(let i=0;i<10;i++){
    const result:CanonicalQueryPage<Row>=await queryModelRecords<Row>(space,model,{...query,page:{limit:100,cursor}});
    items.push(...result.items); cursor=result.nextCursor; if(!cursor)return items;
  }
  throw new Error('记录数量超过当前加载范围，请缩小查询条件。');
}
function message(cause:unknown){return householdErrorMessage(cause,'操作失败，请重试。');}
function value(row:Row|undefined,key:string):string {const v=row?.[key];return typeof v==='string'?v:'';}
type Draft = {model:Model; row?:Row; data:Record<string,unknown>; icon:RecordIconDraft};
function draftFor(model:Model, fields:Field[], row?:Row, extra:Record<string,unknown>={}):Draft {
  return {model,row,icon:iconDraftFor(row?.presentation?.icon),data:{...Object.fromEntries(fields.filter(f=>!(model==='thing_type'&&row&&f.key==='key')).map(f=>[f.key,row?.[f.key]??(f.type==='boolean'?null:'')])),...extra}};
}
function fieldsFor(model:Model):Field[] {
  if(model==='managed_thing')return thingFields;
  if(model==='thing_type')return typeFields;
  if(model==='maintenance_plan')return planFields;
  if(model==='task')return taskFields;
  return profiles[model].fields;
}
function todayIn(timezone:string){
  const p=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  return ['year','month','day'].map(k=>p.find(x=>x.type===k)?.value).join('-');
}
function expiryLabel(date:string|undefined,today:string){
  if(!date)return '';const days=(Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
  return days<0?'已到期':days<=30?'即将到期':'';
}
function Select({label,value,onChange,options,disabled=false}:{label:string;value:string;onChange:(v:string)=>void;options:{value:string;label:string}[];disabled?:boolean}){
  return <label className={fieldLabel}>{label}<select className={input} value={value} onChange={e=>onChange(e.target.value)} disabled={disabled}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
}
function Fields({fields,draft,set}:{fields:Field[];draft:Draft;set:(k:string,v:unknown)=>void}){
  return <div className="grid gap-3 sm:grid-cols-2">{fields.filter(f=>!(draft.model==='thing_type'&&draft.row&&f.key==='key')).map(f=><label key={f.key} className={fieldLabel+' '+(f.type==='textarea'?'sm:col-span-2':'')}>{f.label}{f.required?' *':''}
    {f.type==='boolean'?<select className={input} value={draft.data[f.key]===true?'yes':draft.data[f.key]===false?'no':''} onChange={e=>set(f.key,e.target.value===''?null:e.target.value==='yes')}><option value="">未设置</option><option value="yes">是</option><option value="no">否</option></select>:f.type==='textarea'?<textarea className="min-h-20 w-full rounded-xl border border-stone-200 p-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" maxLength={f.max} value={String(draft.data[f.key]??'')} onChange={e=>set(f.key,e.target.value)}/>:<input className={input} type={f.type==='date'?'date':'text'} required={f.required} maxLength={f.max} value={String(draft.data[f.key]??'')} onChange={e=>set(f.key,e.target.value)}/>}
    </label>)}</div>;
}
export function InventoryPage(){
  const {currentFamily,members,loading:householdLoading}=useHousehold();
  const navigate=useNavigate();const {recordId}=useParams<{recordId?:string}>();
  const space=currentFamily?.id;const writable=currentFamily?.role!=='viewer'&&Boolean(space);
  const [types,setTypes]=useState<Row[]>([]);const [rows,setRows]=useState<Row[]>([]);const [thing,setThing]=useState<Row|null>(null);
  const [profile,setProfile]=useState<Row[]>([]);const [plans,setPlans]=useState<Row[]>([]);const [tasks,setTasks]=useState<Row[]>([]);const [taskError,setTaskError]=useState('');const [taskBusy,setTaskBusy]=useState(false);
  const [searchInput,setSearchInput]=useState('');const [search,setSearch]=useState('');const [typeFilter,setTypeFilter]=useState('');
  const [statusFilter,setStatusFilter]=useState('');
  const [params]=useSearchParams();const typeMode=!recordId&&params.get('view')==='types';
  const [filterOpen,setFilterOpen]=useState(false);const [draft,setDraft]=useState<Draft|null>(null);const [formError,setFormError]=useState('');
  const filtersActive=Boolean(searchInput.trim()||typeFilter||statusFilter);
  useEffect(()=>{if(draft)return;const timer=window.setTimeout(()=>setSearch(searchInput.trim()),320);return()=>window.clearTimeout(timer);},[searchInput,draft]);
  useEffect(()=>{setFormError('');},[draft?.model,draft?.row?.id]);
  const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [sectionError,setSectionError]=useState('');const [revision,setRevision]=useState(0);const [notice,setNotice]=useState('');
  useEffect(()=>{setTypes([]);},[space]);
  useEffect(()=>{
    let live=true;setLoading(true);setError('');setSectionError('');setThing(null);setProfile([]);setPlans([]);setTasks([]);setTaskError('');setRows([]);setDraft(null);
    if(!space){setLoading(false);return;}
    async function load(){
      if(!space)return;
      try{
        const ts=await all(space,'thing_type',{sort:[{field:'name',direction:'asc'}]});
        if(!live)return;setTypes(ts);
        if(!recordId){
          if(typeMode)return;
          const result=await all(space,'managed_thing',{...(search?{search:{text:search}}:{}),...((typeFilter||statusFilter)?{filter:typeFilter&&statusFilter?{and:[relation('typeRef',typeFilter),{field:'status',op:'eq',value:statusFilter}]}:typeFilter?relation('typeRef',typeFilter):{field:'status',op:'eq',value:statusFilter}}:{}),sort:[{field:'name',direction:'asc'}]});
          if(live)setRows(result);return;
        }
        const item=await apiRequest<Row>(path(space,'managed_thing',recordId));if(!live)return;setThing(item);
        const key=profileModel(ts.find(t=>t.id===item.typeRef)?.profileModelKey);
        const [pr,pl,ta]=await Promise.allSettled([key?all(space,key,{filter:relation('thingRef',recordId)}):Promise.resolve([]),all(space,'maintenance_plan',{filter:relation('thingRef',recordId),sort:[{field:'name',direction:'asc'}]}),all(space,'task',{filter:{field:'subject',op:'contains',value:{kind:'record',modelKey:'managed_thing',recordId}},sort:[{field:'dueDate',direction:'asc'}]})]);
        if(!live)return;
        if(pr.status==='fulfilled')setProfile(pr.value);
        if(pl.status==='fulfilled')setPlans(pl.value);
        if(ta.status==='fulfilled')setTasks(ta.value);else setTaskError(message(ta.reason));
        if(pr.status==='rejected'||pl.status==='rejected')setSectionError('专属档案或维护计划读取失败，暂时禁止修改，请刷新后重试。');
        if(pr.status==='fulfilled'&&pr.value.length>1)setSectionError('发现多条专属档案，请先核对数据；暂时禁止修改。');
      }catch(cause){if(live)setError(message(cause));}finally{if(live)setLoading(false);}
    }void load();return()=>{live=false;};
  },[space,recordId,search,typeFilter,statusFilter,typeMode,revision]);
  const update=(k:string,v:unknown)=>setDraft(d=>d?{...d,data:{...d.data,[k]:v}}:null);
  const refresh=()=>setRevision(v=>v+1);
  const selectedType=types.find(t=>t.id===thing?.typeRef);
  const selectedProfile=profileModel(selectedType?.profileModelKey);
  const canEdit=Boolean(writable&&!loading&&!busy&&!taskBusy&&!error);
  const today=currentFamily?todayIn(currentFamily.timezone):'';
  function openThing(row?:Row){setNotice('');setDraft(draftFor('managed_thing',thingFields,row,{typeRef:row?.typeRef??'',status:row?.status??'active',ownerPersonIds:row?.ownerPersonIds??[]}));}
  function openType(row?:Row){setDraft(draftFor('thing_type',typeFields,row,{profileModelKey:row?.profileModelKey??null,status:row?.status??'active'}));}
  function openPlan(row?:Row){if(!thing)return;setDraft(draftFor('maintenance_plan',planFields,row,{...(!row?{thingRef:thing.id}:{}),status:row?.status??'active',assigneePersonIds:row?.assigneePersonIds??[],recurrence:row?.recurrence??null}));}
  async function save(event:FormEvent){
    event.preventDefault();if(!space||!draft||!canEdit)return;setBusy(true);setFormError('');setNotice('');
    try{
      const data={...draft.data};
      for(const f of fieldsFor(draft.model)){
        if(!(f.key in data)||f.type==='boolean')continue;
        const s=String(data[f.key]??'').trim();if(f.required&&!s)throw new Error('请输入'+f.label);data[f.key]=s||null;
      }
      if(draft.model==='managed_thing'){
        if(!data.typeRef)throw new Error('请选择物品类型');
        if(draft.row)delete data.typeRef;
      }
      if(draft.model==='thing_type'){
        if(draft.row){delete data.key;delete data.profileModelKey;}
        else{
          if(typeof data.key!=='string'||data.key.length<2)throw new Error('类型标识至少两个字符');
          const matching=await all(space,'thing_type',{filter:{field:'key',op:'eq',value:data.key}});
          if(matching.length)throw new Error('类型标识已存在');
        }
      }
      if(draft.model==='maintenance_plan'){
        validateRule((data.recurrence??null) as Rule|null);
        if(data.recurrence&&!data.firstDueDate)throw new Error('重复计划必须设置首次执行日期');
        if(typeof data.endDate==='string'&&typeof data.firstDueDate==='string'&&data.endDate<data.firstDueDate)throw new Error('结束日期不能早于首次执行日期');
      }
      if(profileModel(draft.model)&&!draft.row){
        const existing=await all(space,draft.model,{filter:relation('thingRef',String(data.thingRef))});
        if(existing.length)throw new Error('档案已存在，请刷新后编辑');
      }
      const presentation=draft.model==='managed_thing'||draft.model==='thing_type'?await presentationToSave(space,draft.model,draft.icon,draft.row?.presentation?.icon):{};
      const result=await apiRequest<Row>(path(space,draft.model,draft.row?.id),{method:draft.row?'PATCH':'POST',body:JSON.stringify({...data,...presentation,...(draft.row?{version:draft.row.version}:{})})});
      setDraft(null);setNotice(draft.model==='task'?'维护待办已创建，可在待办模块查看。':'已保存');
      if(draft.model==='managed_thing'&&!draft.row)navigate('/inventory/'+encodeURIComponent(result.id));
      refresh();
    }catch(cause){setFormError(message(cause));}finally{setBusy(false);}
  }
  async function actOnTask(task:Row,action:'complete'|'reopen'|'cancel'|'skip-occurrence'){
    if(!space||!canEdit||taskBusy||taskError||draft)return;
    if((action==='cancel'||action==='skip-occurrence')&&!window.confirm(action==='cancel'?'取消这项维护任务？周期任务取消可能停止后续生成。':'跳过本次维护？下一次任务由周期规则决定。'))return;
    setTaskBusy(true);setNotice('');
    try{await apiRequest(path(space,'task',task.id)+'/actions/'+action,{method:'POST',body:JSON.stringify({version:task.version})});refresh();}
    catch(cause){setTaskError(message(cause));}finally{setTaskBusy(false);}
  }
  async function setLifecycle(model:'managed_thing'|'thing_type'|'maintenance_plan',row:Row,status:string){
    if(!space||!canEdit||draft||row.status===status)return;
    if(!window.confirm('将“'+(row.name??'')+'”设为'+(statuses[status]??status)+'？'+(model==='maintenance_plan'?'已有任务按平台周期规则保留或处理。':'不会删除关联记录。')))return;
    setBusy(true);setNotice('');try{await apiRequest(path(space,model,row.id),{method:'PATCH',body:JSON.stringify({status,version:row.version})});setNotice('状态已更新');refresh();}catch(e){setNotice(message(e));}finally{setBusy(false);}
  }
  const people=(key:string)=>draft&&<fieldset className="space-y-2"><legend className="text-sm font-medium text-stone-700">{key==='ownerPersonIds'?'所有人':'执行人'}</legend><div className="grid grid-cols-2 gap-2">{members.filter(m=>m.personId).map(m=>{const id=m.personId!;const ids=Array.isArray(draft.data[key])?draft.data[key] as string[]:[];return <label key={id} className="flex min-w-0 items-center gap-2 rounded-xl bg-stone-50 p-2 text-sm"><input type="checkbox" checked={ids.includes(id)} onChange={e=>update(key,e.target.checked?[...ids,id]:ids.filter(x=>x!==id))}/>{m.displayName||'家庭成员'}</label>;})}</div></fieldset>;
  const renderStatus=(options:string[])=>draft&&<Select label="状态" value={String(draft.data.status)} onChange={v=>update('status',v)} options={options.map(v=>({value:v,label:statuses[v]??v}))}/>;
  return <div className="space-y-4">
    <PageHeader title={recordId?'物品详情':typeMode?'类型管理':'物品管理'} mobileBackTo={recordId||typeMode?'/inventory':undefined}
      mobileActions={<>
        {!recordId&&!typeMode&&<Button size="icon" variant="secondary" className="size-10" disabled={busy||!!draft} aria-expanded={filterOpen} aria-label={filtersActive?'搜索与筛选（已启用）':'搜索与筛选'} title="搜索与筛选" onClick={()=>setFilterOpen(v=>!v)}><SlidersHorizontal className="size-4"/></Button>}
        {!recordId&&writable&&<Button size="icon" className="size-10" variant="primary" disabled={!canEdit||!!draft||(!typeMode&&!types.some(t=>t.status==='active'))} aria-label={typeMode?'新增类型':'新增物品'} title={typeMode?'新增类型':'新增物品'} onClick={()=>typeMode?openType():openThing()}><Plus className="size-4"/></Button>}
      </>}>
      {recordId||typeMode?<Link className="text-sm text-stone-500 hover:text-emerald-800" to="/inventory">返回物品</Link>:<>
        <Link to="/inventory?view=types" className="inline-flex h-10 items-center gap-2 rounded-2xl px-4 text-sm font-medium text-stone-700 ring-1 ring-stone-200 bg-white"><Tags className="size-4"/>类型管理</Link>
        <Button variant="secondary" disabled={busy||!!draft} aria-expanded={filterOpen} onClick={()=>setFilterOpen(v=>!v)}><SlidersHorizontal className="size-4"/>搜索与筛选{filtersActive?' · 已筛选':''}</Button>
      </>}
      {!recordId&&writable&&<Button variant="primary" disabled={!canEdit||!!draft||(!typeMode&&!types.some(t=>t.status==='active'))} onClick={()=>typeMode?openType():openThing()}><Plus className="size-4"/>{typeMode?'新增类型':'新增物品'}</Button>}
    </PageHeader>
    {space&&!recordId&&!typeMode&&filterOpen&&<div className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,0.7fr)] lg:items-end">
      <label className={fieldLabel+' sm:col-span-2 lg:col-span-1'}>搜索物品<span className="relative block"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-stone-400"/><input type="search" aria-label="搜索物品" className={input+' pl-9'} value={searchInput} maxLength={100} onChange={e=>setSearchInput(e.target.value)} placeholder="搜索物品名称或描述"/></span></label>
      <Select label="类型" value={typeFilter} disabled={busy||!!draft||loading} onChange={setTypeFilter} options={[{value:'',label:'全部类型'},...types.map(t=>({value:t.id,label:t.name??'未命名'}))]}/>
      <Select label="状态" value={statusFilter} disabled={busy||!!draft} onChange={setStatusFilter} options={[{value:'',label:'全部状态'},...['active','inactive','lost','disposed','retired'].map(v=>({value:v,label:statuses[v]}))]}/>
      {filtersActive&&<button type="button" className="w-fit text-xs text-emerald-700 hover:underline" onClick={()=>{setSearchInput('');setSearch('');setTypeFilter('');setStatusFilter('');}}>清除筛选</button>}
    </div>}
    {householdLoading||loading?<Card className="p-5 text-sm text-stone-500">正在加载物品…</Card>:!space?<Card className="p-5">请先选择家庭。</Card>:error?<Card className="space-y-2 p-5 text-sm"><p role="alert">{error}</p><p className="text-stone-500">请确认当前环境已发布物品模型，且 HomeMew 有访问权限。</p><Button onClick={refresh}>重试</Button></Card>:null}
    {notice&&<p role="status" className="rounded-xl bg-white p-3 text-sm text-stone-700">{notice}</p>}
    {space&&!loading&&!error&&!recordId&&!typeMode&&<>
      <Card className="divide-y divide-stone-100">{rows.map(r=><Link key={r.id} to={'/inventory/'+encodeURIComponent(r.id)} className="flex items-center gap-3 p-4 hover:bg-stone-50"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">{r.presentation?.icon?<RecordIconMark icon={r.presentation.icon} spaceId={space} modelKey="managed_thing" recordId={r.id} className="text-2xl"/>:<Package className="size-5"/>}</span><div className="min-w-0 flex-1"><p className="break-words font-medium">{r.name}</p><p className="text-xs text-stone-500">{types.find(t=>t.id===r.typeRef)?.name??'类型不可用'} · {statuses[r.status??'']??r.status}</p></div><span className="shrink-0 text-xs text-amber-700">{expiryLabel(r.expiresOn??undefined,today)}</span><ChevronRight className="size-4 shrink-0 text-stone-400"/></Link>)}{!rows.length&&<div className="space-y-3 p-8 text-center text-sm text-stone-500"><p>{types.some(t=>t.status==='active')?(filtersActive?'没有找到符合条件的物品。':'还没有物品记录。'):'请先新增或启用物品类型。'}</p>{!types.some(t=>t.status==='active')&&writable?<Link className="inline-block text-emerald-700" to="/inventory?view=types">前往类型管理</Link>:filtersActive?<button type="button" className="text-emerald-700" onClick={()=>{setSearchInput('');setSearch('');setTypeFilter('');setStatusFilter('');}}>清除筛选</button>:writable&&types.some(t=>t.status==='active')?<Button variant="primary" onClick={()=>openThing()}><Plus className="size-4"/>新增物品</Button>:null}</div>}</Card></>}
    {space&&!loading&&!error&&!recordId&&typeMode&&<Card className="divide-y divide-stone-100">{types.map(t=><div key={t.id} className="flex flex-wrap items-center justify-between gap-2 p-4"><div className="min-w-0 flex-1"><p className="break-words font-medium"><RecordIconMark icon={t.presentation?.icon} spaceId={space} modelKey="thing_type" recordId={t.id} className="mr-1"/>{t.name}</p><p className="text-xs text-stone-500">{t.key} · {profileModel(t.profileModelKey)?profiles[profileModel(t.profileModelKey)!].label:'通用物品'} · {statuses[t.status??'']}</p></div>{writable&&<div className="flex flex-wrap gap-2"><Button disabled={!canEdit||!!draft} onClick={()=>openType(t)}>编辑</Button><Button disabled={!canEdit||!!draft} onClick={()=>void setLifecycle('thing_type',t,t.status==='active'?'inactive':'active')}>{t.status==='active'?'停用':'启用'}</Button></div>}</div>)}{!types.length&&<p className="p-5 text-sm text-stone-500">尚无物品类型，请新增。</p>}</Card>}
    {thing&&!loading&&!error&&<>
      <Card className="space-y-3 p-5"><div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0 flex-1"><h2 className="break-words text-xl font-semibold">{space&&<RecordIconMark icon={thing.presentation?.icon} spaceId={space} modelKey="managed_thing" recordId={thing.id} className="mr-2"/>}{thing.name}</h2><p className="text-sm text-stone-500">{selectedType?.name??'类型不可用'} · {statuses[thing.status??'']}</p></div>{writable&&<div className="flex flex-wrap gap-2"><Button disabled={!canEdit||!!draft} onClick={()=>openThing(thing)}>编辑</Button><Button disabled={!canEdit||!!draft} onClick={()=>void setLifecycle('managed_thing',thing,thing.status==='retired'?'active':'retired')}>{thing.status==='retired'?'恢复使用':'退役'}</Button></div>}</div><p className="whitespace-pre-wrap text-sm">{thing.description||'暂无描述'}</p><p className="text-sm">到期日期：{thing.expiresOn||'未设置'} <span className="text-amber-700">{expiryLabel(thing.expiresOn??undefined,today)}</span></p><p className="text-sm">所有人：{thing.ownerPersonIds?.map(id=>members.find(m=>m.personId===id)?.displayName??'成员不可用').join('、')||'未设置'}</p></Card>
      {sectionError&&<p role="alert" className="text-sm text-amber-800">{sectionError}</p>}
      {selectedProfile&&<Card className="space-y-3 p-5"><div className="flex justify-between"><h2 className="font-semibold">{profiles[selectedProfile].label}</h2>{writable&&<Button disabled={!canEdit||!!sectionError||!!draft} onClick={()=>setDraft(draftFor(selectedProfile,profiles[selectedProfile].fields,profile[0],profile[0]?{}:{thingRef:thing.id}))}>{profile.length?'编辑':'添加档案'}</Button>}</div>
      {profile[0]?profiles[selectedProfile].fields.map(f=><p key={f.key} className="text-sm text-stone-700">{f.label}：{f.type==='boolean'?(profile[0][f.key]===true?'是':profile[0][f.key]===false?'否':'未设置'):value(profile[0],f.key)||'未设置'}</p>):<p className="text-sm text-stone-500">暂无档案</p>}
      {selectedProfile!=='device_profile'&&!profile.length&&<p className="text-xs text-stone-500">请先创建基本档案，再解锁编辑加密字段。</p>}</Card>}
      {space&&profile.length===1&&(selectedProfile==='credential_profile'||selectedProfile==='online_account_profile')&&<EncryptedProfileFields key={space+':'+profile[0].id+':'+profile[0].version} spaceId={space} modelKey={selectedProfile} recordId={profile[0].id} version={profile[0].version} ciphertext={profile[0][selectedProfile==='credential_profile'?'credentialNumber':'password']} documentIds={profile[0].documents} writable={writable&&!busy&&!taskBusy&&!draft&&!sectionError} onChanged={refresh} />}
      <Card className="space-y-3 p-5"><div className="flex justify-between"><h2 className="font-semibold">维护计划</h2>{writable&&<Button disabled={!canEdit||!!sectionError||!!draft} onClick={()=>openPlan()}>新增计划</Button>}</div>{plans.map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3"><div className="min-w-0 flex-1 break-words"><p>{p.name}</p><p className="text-xs text-stone-500">{statuses[p.status??'']} · {value(p,'firstDueDate')||'未设置日期'} · {describeRule((p.recurrence??null) as Rule|null)}</p></div>{writable&&<div className="flex flex-wrap justify-end gap-2"><Button disabled={!canEdit||!!sectionError||!!draft} onClick={()=>openPlan(p)}>编辑</Button>{p.status!=='retired'&&<Button disabled={!canEdit||!!sectionError||!!draft} onClick={()=>void setLifecycle('maintenance_plan',p,p.status==='active'?'paused':'active')}>{p.status==='active'?'暂停':'恢复'}</Button>}{p.status!=='retired'&&<Button disabled={!canEdit||!!sectionError||!!draft} onClick={()=>void setLifecycle('maintenance_plan',p,'retired')}>退役</Button>}</div>}</div>)}{!plans.length&&<p className="text-sm text-stone-500">暂无维护计划</p>}</Card>
      <Card className="space-y-2 p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">维护任务</h2>{writable&&<Button disabled={!canEdit||!!draft} onClick={()=>setDraft(draftFor('task',taskFields,undefined,{subject:{kind:'record',modelKey:'managed_thing',recordId:thing.id},assigneePersonIds:[]}))}>新增任务</Button>}</div>{taskError?<p role="alert" className="text-sm text-amber-800">{taskError} <Button onClick={refresh}>刷新</Button></p>:tasks.map(t=><div key={t.id} className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3"><div className="min-w-0 flex-1"><p className={t.status==='completed'?'line-through text-stone-500':''}>{t.name}</p><p className="text-xs text-stone-500">{value(t,'dueDate')||'无截止日期'} · {t.status==='pending'?'待完成':t.status==='completed'?'已完成':'已取消'}{t.recurrenceOccurrenceId?' · 周期生成':''}</p></div>{writable&&<div className="flex flex-wrap justify-end gap-2">{(t.status==='completed'||t.status==='cancelled')?<Button disabled={!canEdit||!!draft} onClick={()=>void actOnTask(t,'reopen')}>重新打开</Button>:<><Button disabled={!canEdit||!!draft} onClick={()=>void actOnTask(t,'complete')}>完成</Button><Button disabled={!canEdit||!!draft} onClick={()=>void actOnTask(t,'cancel')}>取消</Button>{Boolean(t.recurrenceOccurrenceId)&&<Button disabled={!canEdit||!!draft} onClick={()=>void actOnTask(t,'skip-occurrence')}>跳过本次</Button>}</>}</div>}</div>)}{!taskError&&!tasks.length&&<p className="text-sm text-stone-500">暂无关联任务</p>}<Link to="/tasks" className="text-sm text-emerald-700">查看家庭待办</Link></Card>
      {space&&<RecordContent key={space+':'+thing.id} spaceId={space} modelKey="managed_thing" recordId={thing.id} writable={writable&&!busy&&!draft&&!taskBusy} />}
    </>}
    {space&&<div className="flex items-center justify-between gap-3">
      {!recordId&&!typeMode?<Link to="/inventory?view=types" className="inline-flex min-h-10 items-center gap-2 text-sm text-stone-600 hover:text-emerald-700 lg:invisible"><Tags className="size-4"/>类型管理</Link>:<span/>}
      <Button variant="ghost" disabled={loading||busy||taskBusy||!!draft} onClick={refresh}><RefreshCw className="size-4"/>刷新</Button>
    </div>}
    {draft&&<RecordEditorModal title={(draft.row?'编辑':'新增')+(draft.model==='managed_thing'?'物品':draft.model==='thing_type'?'类型':draft.model==='maintenance_plan'?'维护计划':draft.model==='task'?'维护任务':profiles[draft.model].label)} busy={busy} onClose={()=>{setDraft(null);setFormError('');}} onSubmit={save} error={formError} submitDisabled={!canEdit}>
      {space&&(draft.model==='managed_thing'||draft.model==='thing_type')&&<RecordTitleField label={draft.model==='managed_thing'?'物品名称 *':'类型名称 *'} icon={draft.icon} original={draft.row?.presentation?.icon} spaceId={space} modelKey={draft.model} recordId={draft.row?.id} disabled={busy} onIconChange={icon=>setDraft(d=>d?{...d,icon}:null)}>
        <input className={input} required maxLength={draft.model==='managed_thing'?150:100} value={String(draft.data.name??'')} onChange={e=>update('name',e.target.value)}/>
      </RecordTitleField>}
      <Fields fields={fieldsFor(draft.model).filter(f=>!((draft.model==='managed_thing'||draft.model==='thing_type')&&f.key==='name'))} draft={draft} set={update}/>
      {draft.model==='managed_thing'&&<><Select label="类型" value={String(draft.data.typeRef??'')} disabled={!!draft.row} onChange={v=>update('typeRef',v)} options={[{value:'',label:'选择类型'},...types.filter(t=>t.status==='active'||t.id===draft.data.typeRef).map(t=>({value:t.id,label:t.name??'未命名'}))]}/>{renderStatus(['active','inactive','lost','disposed','retired'])}{people('ownerPersonIds')}</>}
      {draft.model==='thing_type'&&<><Select label="专属档案" value={String(draft.data.profileModelKey??'')} disabled={!!draft.row} onChange={v=>update('profileModelKey',v||null)} options={[{value:'',label:'无'},...Object.entries(profiles).map(([value,p])=>({value,label:p.label}))]}/>{renderStatus(['active','inactive'])}</>}
      {draft.model==='maintenance_plan'&&<>{renderStatus(['active','paused','retired'])}{people('assigneePersonIds')}<RecurrenceEditor value={(draft.data.recurrence??null) as Rule|null} firstDate={String(draft.data.firstDueDate??'')} onChange={v=>update('recurrence',v)} disabled={busy}/></>}
      {draft.model==='task'&&people('assigneePersonIds')}
    </RecordEditorModal>}
  </div>;
}
