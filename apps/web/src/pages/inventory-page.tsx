import { FilterPanel } from '../components/ui/filter-panel';
import { RefreshButton } from '../components/ui/refresh-button';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useMatch, useSearchParams } from 'react-router-dom';
import { Package, Plus, Search, SlidersHorizontal, ChevronRight, Tags, LockOpen, MoreHorizontal, Clock, CircleAlert, FileText } from 'lucide-react';
import { useHousehold } from '../components/household-provider';
import { PageHeader } from '../components/ui/page-header';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { FileUploadField } from '../components/ui/file-upload-field';
import { EncryptedFieldLabel } from '../components/ui/encrypted-field-label';
import { Tabs } from '../components/ui/view-switch';
import { CursorListFooter } from '../components/ui/cursor-list-footer';
import { useCursorList } from '../lib/use-cursor-list';
import { expiryInfo, inventoryQueries, loadPartitionPage, reminderQuery, type InventoryOrder, type ExpiryMode, type PartitionCursor } from '../lib/inventory-list-query.mjs';
import { RecordEditorModal } from '../components/ui/record-editor-modal';
import { RecordTitleField } from '../components/record-title-field';
import { RecordContent } from '../components/record-content';
import { RecordIconMark, iconDraftFor, presentationToSave, type RecordIcon, type RecordIconDraft } from '../components/record-icon';
import { EncryptedProfileFields, uploadEncryptedDocument } from '../components/encrypted-profile-fields';
import { useSpaceCrypto } from '../components/space-crypto-provider';
import { useToast } from '../components/ui/toast';
import { RecurrenceEditor, describeRule, validateRule, type Rule } from '../components/recurrence-editor';
import { ApiError, apiRequest } from '../lib/api-client';
import { queryModelRecords, type CanonicalQuery, type CanonicalQueryPage, type CanonicalQueryFilter } from '../lib/canonical-query';
import { householdErrorMessage } from '../lib/user-facing-error';

type Model = 'managed_thing' | 'thing_type' | 'device_profile' | 'credential_profile' | 'online_account_profile' | 'maintenance_plan' | 'task';
type Row = { id: string; version: number; name?: string; description?: string | null; typeRef?: string | null; thingRef?: string; status?: string; profileModelKey?: string | null; ownerPersonIds?: string[]; expiresOn?: string | null; presentation?: {icon:RecordIcon|null}; [key: string]: unknown };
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
const typeFields: Field[] = [{key:'name',label:'类型名称',required:true,max:100},{key:'description',label:'类型说明',type:'textarea',max:2000}];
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
  return {model,row,icon:iconDraftFor(row?.presentation?.icon),data:{...Object.fromEntries(fields.map(f=>[f.key,row?.[f.key]??(f.type==='boolean'?null:'')])),...extra}};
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
const expiryTone={normal:'text-stone-500',danger:'text-red-700',urgent:'text-orange-700',soon:'text-amber-700'};
function ExpiryMark({date,today}:{date?:string|null;today:string}){
  const info=expiryInfo(date,today);return info.label?<span className={'inline-flex items-center gap-1 whitespace-nowrap text-xs '+expiryTone[info.tone]}>{info.tone==='danger'?<CircleAlert className="size-3.5"/>:<Clock className="size-3.5"/>}{info.label}</span>:null;
}
function Select({label,value,onChange,options,disabled=false}:{label:string;value:string;onChange:(v:string)=>void;options:{value:string;label:string}[];disabled?:boolean}){
  return <label className={fieldLabel}>{label}<select className={input} value={value} onChange={e=>onChange(e.target.value)} disabled={disabled}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
}
function Fields({fields,draft,set}:{fields:Field[];draft:Draft;set:(k:string,v:unknown)=>void}){
  return <div className="grid gap-3 sm:grid-cols-2">{fields.map(f=><label key={f.key} className={fieldLabel+' '+(f.type==='textarea'?'sm:col-span-2':'')}>{f.label}{f.required?' *':''}
    {f.type==='boolean'?<select className={input} value={draft.data[f.key]===true?'yes':draft.data[f.key]===false?'no':''} onChange={e=>set(f.key,e.target.value===''?null:e.target.value==='yes')}><option value="">未设置</option><option value="yes">是</option><option value="no">否</option></select>:f.type==='textarea'?<textarea className="min-h-20 w-full rounded-xl border border-stone-200 p-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" maxLength={f.max} value={String(draft.data[f.key]??'')} onChange={e=>set(f.key,e.target.value)}/>:<input className={input} type={f.type==='date'?'date':'text'} required={f.required} maxLength={f.max} value={String(draft.data[f.key]??'')} onChange={e=>set(f.key,e.target.value)}/>}
    </label>)}</div>;
}
export function InventoryPage(){
  const recordId=useMatch('/inventory/:recordId')?.params.recordId;
  const [listMounted,setListMounted]=useState(!recordId);
  const [listRevision,setListRevision]=useState(0);
  const scroll=useRef(0);
  const previous=useRef(recordId);
  useEffect(()=>{if(!recordId)setListMounted(true);if(previous.current!==recordId){previous.current=recordId;const top=recordId?0:scroll.current;const frame=requestAnimationFrame(()=>window.scrollTo({top}));return()=>cancelAnimationFrame(frame);}},[recordId]);
  useEffect(()=>{if(recordId)return;const capture=()=>{scroll.current=window.scrollY;};window.addEventListener('scroll',capture,{passive:true});return()=>window.removeEventListener('scroll',capture);},[recordId]);
  return <>{(listMounted||!recordId)&&<div hidden={!!recordId}><InventoryScreen visible={!recordId} externalRevision={listRevision} onChanged={()=>setListRevision(v=>v+1)} onOpenDetail={()=>{scroll.current=window.scrollY;}}/></div>}{recordId&&<InventoryScreen key={recordId} recordId={recordId} visible externalRevision={0} onChanged={()=>setListRevision(v=>v+1)}/>}</>;
}
type DetailTab='overview'|'plans'|'tasks';
function InventoryScreen({recordId,visible,externalRevision,onChanged,onOpenDetail}:{recordId?:string;visible:boolean;externalRevision:number;onChanged:()=>void;onOpenDetail?:()=>void}){
  const toast=useToast(),crypto=useSpaceCrypto();
  const liveRef=useRef(true);
  useEffect(()=>{liveRef.current=true;return()=>{liveRef.current=false;};},[]);
  const {currentFamily,members,loading:householdLoading}=useHousehold();
  const navigate=useNavigate();
  const space=currentFamily?.id;const writable=currentFamily?.role!=='viewer'&&Boolean(space);
  const [types,setTypes]=useState<Row[]>([]);const [thing,setThing]=useState<Row|null>(null);
  const [profile,setProfile]=useState<Row[]>([]);const [plans,setPlans]=useState<Row[]>([]);const [tasks,setTasks]=useState<Row[]>([]);const [taskError,setTaskError]=useState('');const [taskBusy,setTaskBusy]=useState(false);
  const [searchInput,setSearchInput]=useState('');const [search,setSearch]=useState('');const [typeFilter,setTypeFilter]=useState('');
  const [statusFilter,setStatusFilter]=useState('active');
  const [expiry,setExpiry]=useState<ExpiryMode>('all');const [order,setOrder]=useState<InventoryOrder>('priority');
  const [reminders,setReminders]=useState<{expired:boolean;soon:boolean}|null>(null);
  const [tab,setTab]=useState<DetailTab>('overview');
  const [visited,setVisited]=useState<DetailTab[]>(['overview']);
  const [moreOpen,setMoreOpen]=useState(false);
  const scrollPositions=useRef<Partial<Record<DetailTab,number>>>({});
  function switchTab(next:DetailTab){if(next===tab)return;scrollPositions.current[tab]=window.scrollY;setVisited(old=>old.includes(next)?old:[...old,next]);setTab(next);requestAnimationFrame(()=>window.scrollTo({top:scrollPositions.current[next]??0}));}
  const [planRevision,setPlanRevision]=useState(0),[taskRevision,setTaskRevision]=useState(0);
  const [planLoading,setPlanLoading]=useState(false),[tasksLoading,setTasksLoading]=useState(false),[planError,setPlanError]=useState('');
  const [profileDraft,setProfileDraft]=useState<Draft|null>(null),[secret,setSecret]=useState(''),[secretChanged,setSecretChanged]=useState(false),[password,setPassword]=useState(''),[unlockError,setUnlockError]=useState(''),[files,setFiles]=useState<File[]>([]),[removedDocs,setRemovedDocs]=useState<string[]>([]),[partial,setPartial]=useState(false),[uncertain,setUncertain]=useState(false);
  const [secretLoading,setSecretLoading]=useState(false),[secretReadError,setSecretReadError]=useState('');
  const uploadedDocs=useRef<Map<File,string>>(new Map());
  const profileCreateId=useRef<string|null>(null);
  const sensitiveInvalidated=useRef(false);
  useEffect(()=>{if(secretChanged||files.length||removedDocs.length){sensitiveInvalidated.current=true;setUnlockError('空间已锁定，未保存的加密输入已清除，请重新输入。');}setSecret('');setSecretChanged(false);setSecretLoading(false);setSecretReadError('');setPassword('');setFiles([]);setRemovedDocs([]);uploadedDocs.current.clear();},[crypto.lockEpoch]);
  const [params]=useSearchParams();const typeMode=!recordId&&params.get('view')==='types';
  const [filterOpen,setFilterOpen]=useState(false);const [draft,setDraft]=useState<Draft|null>(null);const [formError,setFormError]=useState('');
  const secretModel=profileDraft?.model==='credential_profile'||profileDraft?.model==='online_account_profile'?profileDraft.model:null;
  const secretField=secretModel==='credential_profile'?'credentialNumber':'password';
  const secretRecord=profileDraft?.row?.id;
  const secretWire=profileDraft?.row?.[secretField];
  // Populate the actual editable value only in the unlocked, current form.
  // Reading a value is not a mutation; untouched values are omitted on save.
  useEffect(()=>{
    setSecretReadError('');setSecretLoading(false);
    if(!visible||draft?.model!=='managed_thing'||!space||!secretModel||!secretRecord||typeof secretWire!=='string'||!crypto.unlocked)return;
    let live=true;const g=crypto.generation.current;setSecretLoading(true);
    void (async()=>{try{const plain=await crypto.current().decryptText({spaceId:space,modelKey:secretModel,recordId:secretRecord,fieldKey:secretField},secretWire);if(live&&g===crypto.generation.current)setSecret(plain);}
      catch{if(live&&g===crypto.generation.current)setSecretReadError('无法读取已有加密值，请重新解锁后重试。普通字段仍可保存。');}
      finally{if(live&&g===crypto.generation.current)setSecretLoading(false);}})();
    return()=>{live=false;};
  },[visible,draft?.model,space,secretModel,secretRecord,secretWire,secretField,crypto.unlocked,crypto.lockEpoch,crypto.current]);
  const filtersActive=Boolean(searchInput.trim()||typeFilter||statusFilter!=='active'||expiry!=='all'||order!=='priority');
  function clearFilters(){setSearchInput('');setSearch('');setTypeFilter('');setStatusFilter('active');setExpiry('all');setOrder('priority');}
  function toggleExpiry(mode:Exclude<ExpiryMode,'all'>){setExpiry(old=>old===mode?'all':mode);setStatusFilter('active');}
  function changeStatus(status:string){setStatusFilter(status);if(status!=='active')setExpiry('all');}
  useEffect(()=>{if(draft)return;const timer=window.setTimeout(()=>setSearch(searchInput.trim()),320);return()=>window.clearTimeout(timer);},[searchInput,draft]);
  const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [sectionError,setSectionError]=useState('');const [revision,setRevision]=useState(0);const [loaded,setLoaded]=useState(false);
  const today=currentFamily?todayIn(currentFamily.timezone):'';
  const queries=today?inventoryQueries({search,typeRef:typeFilter,status:statusFilter,expiry,order,today}):[];
  const queryKey=JSON.stringify([space,queries]);
  const list=useCursorList<Row,PartitionCursor>({queryKey,revision:revision+externalRevision,enabled:!!space&&!!today&&visible&&!recordId&&!typeMode,
    load:cursor=>loadPartitionPage(queries,cursor,q=>queryModelRecords<Row>(space!,'managed_thing',q)),
    errorMessage:message,authorityError:e=>e instanceof ApiError&&[401,403,404].includes(e.status??0)});
  const rows=list.items;
  useEffect(()=>{if(!space||!today||recordId||typeMode||!visible)return;let active=true;
    void Promise.all((['expired','soon'] as const).map(mode=>queryModelRecords<Row>(space,'managed_thing',reminderQuery(mode,today)))).then(([a,b])=>{if(active)setReminders({expired:a.items.length>0,soon:b.items.length>0});},()=>{if(active)setReminders(null);});return()=>{active=false;};
  },[space,today,recordId,typeMode,visible,revision,externalRevision]);
  useEffect(()=>{setTypes([]);},[space]);
  useEffect(()=>{
    if(!visible)return;let live=true;setLoading(true);setError('');setSectionError('');
    if(!space){setLoading(false);setLoaded(true);return;}
    async function load(){
      if(!space)return;
      try{
        const ts=await all(space,'thing_type',{sort:[{field:'name',direction:'asc'}]});
        if(!live)return;setTypes(ts);
        if(!recordId)return;
        const item=await apiRequest<Row>(path(space,'managed_thing',recordId));if(!live)return;setThing(item);
        const key=profileModel(ts.find(t=>t.id===item.typeRef)?.profileModelKey);
        const pr=await (key?all(space,key,{filter:relation('thingRef',recordId)}):Promise.resolve([])).then(value=>({status:'fulfilled' as const,value}),()=>({status:'rejected' as const}));
        if(!live)return;
        if(pr.status==='fulfilled')setProfile(pr.value);
        if(pr.status==='rejected'){setProfile([]);setSectionError('专属档案读取失败，暂时禁止修改，请刷新后重试。');}
        if(pr.status==='fulfilled'&&pr.value.length>1)setSectionError('发现多条专属档案，请先核对数据；暂时禁止修改。');
      }catch(cause){if(live){setError(message(cause));if(cause instanceof ApiError&&[401,403,404].includes(cause.status??0)){if(recordId)onChanged();setThing(null);setProfile([]);setTypes([]);crypto.lock();}}}finally{if(live){setLoaded(true);setLoading(false);}}
    }void load();return()=>{live=false;};
  },[space,recordId,typeMode,revision,externalRevision,visible]);
  const update=(k:string,v:unknown)=>setDraft(d=>d?{...d,data:{...d.data,[k]:v}}:null);
  const plansVisited=visited.includes('plans'),tasksVisited=visited.includes('tasks');
  useEffect(()=>{if(!space||!recordId||!plansVisited)return;let live=true;setPlanLoading(true);setPlanError('');
    all(space,'maintenance_plan',{filter:relation('thingRef',recordId),sort:[{field:'name',direction:'asc'}]}).then(v=>{if(live)setPlans(v);},e=>{if(live)setPlanError(message(e));}).finally(()=>{if(live)setPlanLoading(false);});return()=>{live=false;};
  },[space,recordId,plansVisited,planRevision]);
  useEffect(()=>{if(!space||!recordId||!tasksVisited)return;let live=true;setTasksLoading(true);setTaskError('');
    all(space,'task',{filter:{field:'subject',op:'contains',value:{kind:'record',modelKey:'managed_thing',recordId}},sort:[{field:'dueDate',direction:'asc'}]}).then(v=>{if(live)setTasks(v);},e=>{if(live)setTaskError(message(e));}).finally(()=>{if(live)setTasksLoading(false);});return()=>{live=false;};
  },[space,recordId,tasksVisited,taskRevision]);
  const refresh=()=>{setRevision(v=>v+1);setPlanRevision(v=>v+1);setTaskRevision(v=>v+1);};
  const refreshRelated=()=>{setPlanRevision(v=>v+1);setTaskRevision(v=>v+1);};
  const selectedType=types.find(t=>t.id===thing?.typeRef);
  const selectedProfile=profileModel(selectedType?.profileModelKey);
  const canEdit=Boolean(writable&&!loading&&!busy&&!taskBusy&&!error&&!list.error);
  function resetSensitive(){setSecret('');setSecretChanged(false);setSecretLoading(false);setSecretReadError('');setPassword('');setFiles([]);setRemovedDocs([]);setUnlockError('');uploadedDocs.current.clear();profileCreateId.current=null;sensitiveInvalidated.current=false;}
  function closeDraft(){if(partial||uncertain){if(!window.confirm(partial?'部分内容已保存，关闭将放弃剩余未保存输入。继续关闭？':'提交结果尚未确认，请关闭后核对记录。继续关闭？'))return;}const savedId=partial&&draft?.model==='managed_thing'?draft.row?.id:undefined;setDraft(null);setProfileDraft(null);setPartial(false);setUncertain(false);setFormError('');resetSensitive();if(savedId&&!recordId)navigate('/inventory/'+encodeURIComponent(savedId));else if(partial||uncertain)setRevision(v=>v+1);}
  function openThing(row?:Row){resetSensitive();setPartial(false);setUncertain(false);setFormError('');setDraft(draftFor('managed_thing',thingFields,row,{typeRef:row?.typeRef??'',status:row?.status??'active',ownerPersonIds:row?.ownerPersonIds??[]}));const key=profileModel(types.find(t=>t.id===row?.typeRef)?.profileModelKey);setProfileDraft(key?draftFor(key,profiles[key].fields,profile[0]):null);}
  function chooseType(id:string){update('typeRef',id);resetSensitive();const key=profileModel(types.find(t=>t.id===id)?.profileModelKey);setProfileDraft(key?draftFor(key,profiles[key].fields):null);}
  async function unlockEditor(){if(!password||!profileDraft||crypto.unlocking)return;const p=password;setPassword('');setUnlockError('');try{await crypto.unlock(p,profileDraft.model);}catch{setUnlockError('无法解锁，请检查空间密码及当前权限。');}}
  const updateProfile=(key:string,val:unknown)=>setProfileDraft(d=>d?{...d,data:{...d.data,[key]:val}}:null);
  function cleanFields(d:Draft){const data={...d.data};for(const f of fieldsFor(d.model)){if(!(f.key in data)||f.type==='boolean')continue;const s=String(data[f.key]??'').trim();if(f.required&&!s)throw new Error('请输入'+f.label);data[f.key]=s||null;}return data;}
  async function saveObject(d:Draft){
    if(!space)return;
    const data=cleanFields(d);
    if(d.row?.typeRef||!data.typeRef)delete data.typeRef;
    else if(!types.some(t=>t.id===data.typeRef&&t.status==='active'))throw new Error('所选物品类型不可用，请重新选择');
    const pd=profileDraft;
    const hasProfile=!!pd&&(!!pd.row||Object.values(pd.data).some(v=>v!==null&&v!==''&&v!==undefined)||secretChanged||files.length>0||removedDocs.length>0);
    const profileData=hasProfile&&pd?cleanFields(pd):null;
    const encrypted=pd&&(pd.model==='credential_profile'||pd.model==='online_account_profile')?pd.model:null;
    const sensitive=secretChanged||files.length>0||removedDocs.length>0;
    if(sensitiveInvalidated.current)throw new Error('加密输入已因锁定清除，请重新录入或确认不保存加密内容。');
    if(sensitive&&(!encrypted||!crypto.unlocked))throw new Error('请先解锁加密字段');
    if(secretChanged&&new TextEncoder().encode(secret).length>65536)throw new Error('加密字段不能超过 64 KiB');
    if(files.some(f=>f.size<1||f.size>100*1024*1024))throw new Error('请选择不超过 100 MiB 的文件');
    const g=crypto.generation.current;
    const ensure=()=>{if(!liveRef.current)throw new Error('已离开当前物品');if(sensitive){if(g!==crypto.generation.current)throw new Error('空间已锁定');crypto.current();}};
    let item=d.row;
    // All logical validation before the first durable mutation. Track acknowledged
    // steps and reuse their identities; never replay an unknown create outcome.
    if(!partial){
      const presentation=await presentationToSave(space,'managed_thing',d.icon,d.row?.presentation?.icon);ensure();
      try{item=await apiRequest<Row>(path(space,'managed_thing',d.row?.id),{method:d.row?'PATCH':'POST',body:JSON.stringify({...data,...presentation,...(d.row?{version:d.row.version}:{})})});}
      catch(e){if(!(e instanceof ApiError)||!e.status||e.status>=500)setUncertain(true);throw e;}
      if(!liveRef.current)return;
      setPartial(true);setDraft({...d,row:item,icon:iconDraftFor(item.presentation?.icon)});
      if(recordId)setThing(item);onChanged();
    }
    if(!item)throw new Error('物品保存结果缺失');
    if(pd&&profileData){
      ensure();
      const existing=await all(space,pd.model,{filter:relation('thingRef',item.id)});
      ensure();
      if(existing.length>1||(!pd.row&&existing.length)|| (pd.row&&(!existing[0]||existing[0].id!==pd.row.id||existing[0].version!==pd.row.version)))throw new Error('档案状态已变化，请关闭表单后刷新核对，避免覆盖或重复创建。');
      const profileId=pd.row?.id??(encrypted?(profileCreateId.current??= 'rec_'+window.crypto.randomUUID().replaceAll('-','')):undefined);
      if(!pd.row){profileData.thingRef=item.id;if(profileId)profileData.id=profileId;}
      if(encrypted&&secretChanged){const fieldKey=encrypted==='credential_profile'?'credentialNumber':'password';profileData[fieldKey]=secret?await crypto.current().encryptText({spaceId:space,modelKey:encrypted,recordId:profileId!,fieldKey},secret):null;ensure();}
      if(encrypted==='credential_profile'&&(files.length||removedDocs.length)){
        const docIds=Array.isArray(pd.row?.documents)?(pd.row.documents as string[]).filter(id=>!removedDocs.includes(id)):[];
        if(docIds.length+files.length>100)throw new Error('扫描件最多 100 份');
        for(const file of files){ensure();let id=uploadedDocs.current.get(file);if(!id){id=await uploadEncryptedDocument(crypto,space,encrypted,file,pd.row?.id);ensure();uploadedDocs.current.set(file,id);}docIds.push(id);}
        profileData.documents=docIds;
      }
      ensure();
      try{const saved=await apiRequest<Row>(path(space,pd.model,pd.row?.id),{method:pd.row?'PATCH':'POST',body:JSON.stringify({...profileData,...(pd.row?{version:pd.row.version}:{})})});if(liveRef.current)setProfile([saved]);}
      catch(e){if(!(e instanceof ApiError)||!e.status||e.status>=500)setUncertain(true);throw e;}
    }
    if(!liveRef.current)return;
    setDraft(null);setProfileDraft(null);setPartial(false);setUncertain(false);resetSensitive();toast('已保存');
    if(!recordId)navigate('/inventory/'+encodeURIComponent(item.id));
  }
  function openType(row?:Row){setFormError('');setDraft(draftFor('thing_type',typeFields,row,{profileModelKey:row?.profileModelKey??null,status:row?.status??'active'}));}
  function openPlan(row?:Row){if(!thing)return;setFormError('');setDraft(draftFor('maintenance_plan',planFields,row,{...(!row?{thingRef:thing.id}:{}),status:row?.status??'active',assigneePersonIds:row?.assigneePersonIds??[],recurrence:row?.recurrence??null}));}
  async function save(event:FormEvent){
    event.preventDefault();if(!space||!draft||!canEdit||uncertain)return;setBusy(true);setFormError('');
    try{
      if(draft.model==='managed_thing'){await saveObject(draft);return;}
      const data=cleanFields(draft);
      // V2: ThingType.key no longer exists. Preserve the Profile mapping of an existing type.
      if(draft.model==='thing_type'&&draft.row)delete data.profileModelKey;
      if(draft.model==='maintenance_plan'){
        validateRule((data.recurrence??null) as Rule|null);
        if(data.recurrence&&!data.firstDueDate)throw new Error('重复计划必须设置首次执行日期');
        if(typeof data.endDate==='string'&&typeof data.firstDueDate==='string'&&data.endDate<data.firstDueDate)throw new Error('结束日期不能早于首次执行日期');
      }
      if(profileModel(draft.model)&&!draft.row){
        const existing=await all(space,draft.model,{filter:relation('thingRef',String(data.thingRef))});
        if(existing.length)throw new Error('档案已存在，请刷新后编辑');
      }
      const presentation=draft.model==='thing_type'?await presentationToSave(space,draft.model,draft.icon,draft.row?.presentation?.icon):{};
      const result=await apiRequest<Row>(path(space,draft.model,draft.row?.id),{method:draft.row?'PATCH':'POST',body:JSON.stringify({...data,...presentation,...(draft.row?{version:draft.row.version}:{})})});
      if(!liveRef.current)return;setDraft(null);toast('已保存');
      if(draft.model==='thing_type'){setTypes(old=>[...old.filter(t=>t.id!==result.id),result].sort((a,b)=>(a.name??'').localeCompare(b.name??'')));onChanged();}
      if(draft.model==='maintenance_plan'){setPlans(old=>[...old.filter(t=>t.id!==result.id),result]);refreshRelated();}
      if(draft.model==='task')setTasks(old=>[...old,result]);
    }catch(cause){if(liveRef.current)setFormError(message(cause));}finally{if(liveRef.current)setBusy(false);}
  }
  async function actOnTask(task:Row,action:'complete'|'reopen'|'cancel'|'skip-occurrence'){
    if(!space||!canEdit||taskBusy||tasksLoading||taskError||draft)return;
    if((action==='cancel'||action==='skip-occurrence')&&!window.confirm(action==='cancel'?'取消这项维护任务？周期任务取消可能停止后续生成。':'跳过本次维护？下一次任务由周期规则决定。'))return;
    setTaskBusy(true);
    try{await apiRequest(path(space,'task',task.id)+'/actions/'+action,{method:'POST',body:JSON.stringify({version:task.version})});if(liveRef.current){refreshRelated();toast('状态已更新');}}
    catch(cause){setTaskError(message(cause));}finally{setTaskBusy(false);}
  }
  async function setLifecycle(model:'managed_thing'|'thing_type'|'maintenance_plan',row:Row,status:string){
    if(!space||!canEdit||draft||row.status===status||(model==='maintenance_plan'&&(planLoading||!!planError)))return;
    if(!window.confirm('将“'+(row.name??'')+'”设为'+(statuses[status]??status)+'？'+(model==='maintenance_plan'?'已有任务按平台周期规则保留或处理。':'不会删除关联记录。')))return;
    setBusy(true);try{const saved=await apiRequest<Row>(path(space,model,row.id),{method:'PATCH',body:JSON.stringify({status,version:row.version})});if(!liveRef.current)return;if(model==='managed_thing'){setThing(saved);onChanged();}else if(model==='thing_type'){setTypes(old=>old.map(t=>t.id===saved.id?saved:t));onChanged();}else{setPlans(old=>old.map(t=>t.id===saved.id?saved:t));refreshRelated();}toast('状态已更新');}catch(e){toast(message(e),'error');}finally{setBusy(false);}
  }
  const people=(key:string)=>draft&&<fieldset className="space-y-2"><legend className="text-sm font-medium text-stone-700">{key==='ownerPersonIds'?'所有人':'执行人'}</legend><div className="grid grid-cols-2 gap-2">{members.filter(m=>m.personId).map(m=>{const id=m.personId!;const ids=Array.isArray(draft.data[key])?draft.data[key] as string[]:[];return <label key={id} className="flex min-w-0 items-center gap-2 rounded-xl bg-stone-50 p-2 text-sm"><input type="checkbox" checked={ids.includes(id)} onChange={e=>update(key,e.target.checked?[...ids,id]:ids.filter(x=>x!==id))}/>{m.displayName||'家庭成员'}</label>;})}</div></fieldset>;
  const renderStatus=(options:string[])=>draft&&<Select label="状态" value={String(draft.data.status)} onChange={v=>update('status',v)} options={options.map(v=>({value:v,label:statuses[v]??v}))}/>;
  return <div className="space-y-4">
    <PageHeader title={recordId?'物品详情':typeMode?'类型管理':'物品管理'} mobileBackTo={recordId||typeMode?'/inventory':undefined}
      mobileActions={<>
        {!recordId&&!typeMode&&<Button size="icon" variant="secondary" className="size-10" disabled={busy||!!draft} aria-expanded={filterOpen} aria-controls="inventory-search-filters" aria-label={filtersActive?'搜索与筛选（已启用）':'搜索与筛选'} title="搜索与筛选" onClick={()=>setFilterOpen(v=>!v)}><SlidersHorizontal className="size-4"/></Button>}
        {!recordId&&writable&&<Button size="icon" className="size-10" variant="primary" disabled={!canEdit||!!draft} aria-label={typeMode?'新增类型':'新增物品'} title={typeMode?'新增类型':'新增物品'} onClick={()=>typeMode?openType():openThing()}><Plus className="size-4"/></Button>}
      </>}>
      {recordId||typeMode?<Link className="text-sm text-stone-500 hover:text-emerald-800" to="/inventory">返回物品</Link>:<>
        <Link to="/inventory?view=types" className="inline-flex h-10 items-center gap-2 rounded-2xl px-4 text-sm font-medium text-stone-700 ring-1 ring-stone-200 bg-white"><Tags className="size-4"/>类型管理</Link>
        <Button variant="secondary" disabled={busy||!!draft} aria-expanded={filterOpen} aria-controls="inventory-search-filters" onClick={()=>setFilterOpen(v=>!v)}><SlidersHorizontal className="size-4"/>搜索与筛选{filtersActive?' · 已筛选':''}</Button>
      </>}
      {!recordId&&writable&&<Button variant="primary" disabled={!canEdit||!!draft} onClick={()=>typeMode?openType():openThing()}><Plus className="size-4"/>{typeMode?'新增类型':'新增物品'}</Button>}
    </PageHeader>
    {space&&!recordId&&<div className="flex items-center justify-between gap-2">{!typeMode&&<div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500"><Link to="/inventory?view=types" className="inline-flex shrink-0 items-center gap-1 text-sm text-stone-600 hover:text-emerald-700 lg:hidden"><Tags className="size-4"/>类型管理</Link><span className="hidden sm:inline">{statusFilter?statuses[statusFilter]:'全部状态'}的物品</span><select aria-label="物品排序" className="min-w-0 max-w-full rounded-lg bg-transparent py-1 text-xs" value={order} onChange={e=>setOrder(e.target.value as InventoryOrder)}><option value="priority">到期风险优先</option><option value="expiry-asc">到期日 · 从早到晚</option><option value="expiry-desc">到期日 · 从晚到早</option><option value="name">名称</option></select></div>}<RefreshButton loading={loading||list.loading||list.more} disabled={busy||taskBusy||!!draft} onRefresh={refresh}/></div>}
    {space&&!recordId&&!typeMode&&filterOpen&&<FilterPanel id="inventory-search-filters" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,.7fr)_minmax(0,.7fr)] lg:items-end">
      <label className={fieldLabel+' sm:col-span-2 lg:col-span-1'}>搜索物品<span className="relative block"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-stone-400"/><input type="search" aria-label="搜索物品" className={input+' pl-9'} value={searchInput} maxLength={100} onChange={e=>setSearchInput(e.target.value)} placeholder="搜索物品名称或描述"/></span></label>
      <Select label="类型" value={typeFilter} disabled={busy||!!draft} onChange={setTypeFilter} options={[{value:'',label:'全部类型'},...types.map(t=>({value:t.id,label:t.name??'未命名'}))]}/>
      <Select label="状态" value={statusFilter} disabled={busy||!!draft} onChange={changeStatus} options={[{value:'',label:'全部状态'},...['active','inactive','lost','disposed','retired'].map(v=>({value:v,label:statuses[v]}))]}/>
      <Select label="有效期" value={expiry} onChange={v=>setExpiry(v as ExpiryMode)} options={[{value:'all',label:'全部有效期'},{value:'expired',label:'已到期'},{value:'soon',label:'30 天内到期'}]}/>
      {filtersActive&&<button type="button" className="w-fit text-xs text-emerald-700 hover:underline" onClick={clearFilters}>清除筛选</button>}
    </FilterPanel>}
    {householdLoading||((recordId||typeMode)&&loading&&!loaded)?<Card className="space-y-4 p-5 animate-pulse" aria-label="正在加载物品"><div className="h-7 w-1/3 rounded bg-stone-100"/><div className="h-4 w-1/2 rounded bg-stone-100"/><div className="h-20 rounded bg-stone-100"/></Card>:!space?<Card className="p-5">请先选择家庭。</Card>:error?<Card className="space-y-2 p-5 text-sm"><p role="alert">{error}</p><p className="text-stone-500">请确认当前环境已发布物品模型，且 HomeMew 有访问权限。</p><Button onClick={refresh}>重试</Button></Card>:null}
    {space&&!error&&!recordId&&!typeMode&&<>
      {(reminders?.expired||reminders?.soon||expiry!=='all')&&<div className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {(reminders?.expired||expiry==='expired')&&<button type="button" aria-pressed={expiry==='expired'&&statusFilter==='active'} onClick={()=>toggleExpiry('expired')} className={'inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-red-700 '+(expiry==='expired'&&statusFilter==='active'?'bg-red-50 font-semibold':'hover:bg-red-50')}><CircleAlert className="size-3.5"/>已到期</button>}
        {(reminders?.soon||expiry==='soon')&&<button type="button" aria-pressed={expiry==='soon'&&statusFilter==='active'} onClick={()=>toggleExpiry('soon')} className={'inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-amber-700 '+(expiry==='soon'&&statusFilter==='active'?'bg-amber-50 font-semibold':'hover:bg-amber-50')}><Clock className="size-3.5"/>30 天内到期</button>}
        {expiry!=='all'&&<button type="button" className="text-stone-500 hover:underline" onClick={()=>setExpiry('all')}>清除有效期筛选</button>}
      </div>}
      {list.error&&<div role="alert" className="flex items-center justify-between gap-2 text-sm text-amber-800">{list.error}<Button variant="ghost" onClick={refresh}>重试</Button></div>}
      {!list.loaded&&<Card className="space-y-3 p-5 animate-pulse" aria-label="正在加载物品">{[0,1,2].map(n=><div key={n} className="flex items-center gap-3"><div className="size-11 rounded-xl bg-stone-100"/><div className="h-4 w-1/2 rounded bg-stone-100"/></div>)}</Card>}
      {list.loaded&&<Card className="divide-y divide-stone-100">{rows.map(r=><Link key={r.id} to={'/inventory/'+encodeURIComponent(r.id)} onClick={onOpenDetail} className="flex items-center gap-3 p-4 hover:bg-stone-50"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">{r.presentation?.icon?<RecordIconMark icon={r.presentation.icon} spaceId={space} modelKey="managed_thing" recordId={r.id} className="text-2xl"/>:<Package className="size-5"/>}</span><div className="min-w-0 flex-1"><p className="break-words font-medium">{r.name}</p><p className="text-xs text-stone-500">{r.typeRef?(types.find(t=>t.id===r.typeRef)?.name??'类型不可用'):'未分类'} · {statuses[r.status??'']??r.status}{r.expiresOn?' · '+r.expiresOn:''}</p></div><ExpiryMark date={r.expiresOn} today={today}/><ChevronRight className="size-4 shrink-0 text-stone-400"/></Link>)}{!list.loading&&!list.error&&!rows.length&&<div className="space-y-3 p-8 text-center text-sm text-stone-500"><p>{filtersActive?'没有找到符合条件的物品。':'还没有物品记录。'}</p>{filtersActive?<button type="button" className="text-emerald-700" onClick={clearFilters}>清除筛选</button>:writable?<Button variant="primary" disabled={!canEdit||!!draft} onClick={()=>openThing()}><Plus className="size-4"/>新增物品</Button>:null}</div>}</Card>}
      {list.loading&&list.loaded&&<p className="text-center text-xs text-stone-500">正在刷新…</p>}
      <CursorListFooter loaded={list.loaded&&!list.error&&(rows.length>0||list.cursor!==null)} hasMore={list.cursor!==null} loading={list.more} error={list.moreError} enabled={visible&&!list.loading&&!busy&&!draft} onMore={()=>void list.loadMore()} endLabel="已显示全部物品"/></>}
    {space&&loaded&&!error&&!recordId&&typeMode&&<Card className="divide-y divide-stone-100">{types.map(t=><div key={t.id} className="flex flex-wrap items-center justify-between gap-2 p-4"><div className="min-w-0 flex-1"><p className="break-words font-medium"><RecordIconMark icon={t.presentation?.icon} spaceId={space} modelKey="thing_type" recordId={t.id} className="mr-1"/>{t.name}</p><p className="text-xs text-stone-500">{profileModel(t.profileModelKey)?profiles[profileModel(t.profileModelKey)!].label:'通用物品'} · {statuses[t.status??'']}</p></div>{writable&&<div className="flex flex-wrap gap-2"><Button disabled={!canEdit||!!draft} onClick={()=>openType(t)}>编辑</Button><Button disabled={!canEdit||!!draft} onClick={()=>void setLifecycle('thing_type',t,t.status==='active'?'inactive':'active')}>{t.status==='active'?'停用':'启用'}</Button></div>}</div>)}{!loading&&!types.length&&<p className="p-5 text-sm text-stone-500">尚无物品类型，请新增。</p>}</Card>}
    {recordId&&thing&&<>
      <Card className="space-y-3 p-5"><div className="flex flex-wrap items-center gap-3"><span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">{space&&thing.presentation?.icon?<RecordIconMark icon={thing.presentation.icon} spaceId={space} modelKey="managed_thing" recordId={thing.id} className="text-3xl"/>:<Package className="size-6"/>}</span><div className="min-w-0 flex-1"><h2 className="break-words text-xl font-semibold">{thing.name}</h2><p className="text-sm text-stone-500">{thing.typeRef?(selectedType?.name??'类型不可用'):'未分类'} · {statuses[thing.status??'']}</p></div>{writable&&<div className="relative flex gap-2"><Button variant="primary" disabled={!canEdit||!!draft||!!sectionError} onClick={()=>openThing(thing)}>编辑</Button><Button size="icon" variant="ghost" aria-label="更多操作" aria-expanded={moreOpen} onClick={()=>setMoreOpen(v=>!v)}><MoreHorizontal className="size-5"/></Button>{moreOpen&&<div className="absolute right-0 top-11 z-10 rounded-xl border border-stone-200 bg-white p-1 shadow-lg"><Button variant="ghost" disabled={!canEdit||!!draft} onClick={()=>{setMoreOpen(false);void setLifecycle('managed_thing',thing,thing.status==='retired'?'active':'retired');}}>{thing.status==='retired'?'恢复使用':'退役'}</Button></div>}</div>}</div></Card>
      <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><Tabs label="物品详情" value={tab} options={[{value:'overview',label:'概览'},{value:'plans',label:'维护计划'},{value:'tasks',label:'任务'}]} onChange={switchTab}/></div><RefreshButton loading={loading||list.loading||list.more||planLoading||tasksLoading} disabled={busy||taskBusy||!!draft} onRefresh={refresh}/></div>
      <div role="tabpanel" hidden={tab!=='overview'} className="space-y-4">
      <Card className="space-y-4 p-5"><h2 className="font-semibold">基本信息</h2><dl className="space-y-3 text-sm"><div className="flex justify-between gap-4"><dt className="text-stone-500">所有人</dt><dd className="text-right">{thing.ownerPersonIds?.map(id=>members.find(m=>m.personId===id)?.displayName??'成员不可用').join('、')||'未设置'}</dd></div><div className="flex justify-between gap-4"><dt className="text-stone-500">到期日期</dt><dd>{thing.expiresOn||'未设置'} <ExpiryMark date={thing.expiresOn} today={today}/></dd></div><div className="flex justify-between gap-4"><dt className="shrink-0 text-stone-500">描述</dt><dd className="min-w-0 whitespace-pre-wrap break-words text-right">{thing.description||'未设置'}</dd></div></dl>
      {sectionError&&<p role="alert" className="text-sm text-amber-800">{sectionError}</p>}
      {selectedProfile&&<div className="space-y-3 border-t border-stone-100 pt-4">{space&&(selectedProfile==='credential_profile'||selectedProfile==='online_account_profile')?<EncryptedProfileFields key={space+':'+thing.id+':'+selectedProfile+':'+tab+':'+(profile[0]?.version??0)} spaceId={space} modelKey={selectedProfile} recordId={profile[0]?.id} ciphertext={profile[0]?.[selectedProfile==='credential_profile'?'credentialNumber':'password']} documentIds={profile[0]?.documents} heading={profiles[selectedProfile].label}>{profiles[selectedProfile].fields.map(f=><div key={f.key} className="flex justify-between gap-4 text-sm"><span className="shrink-0 text-stone-500">{f.label}</span><span className="min-w-0 break-words text-right">{f.type==='boolean'?(profile[0]?.[f.key]===true?'是':profile[0]?.[f.key]===false?'否':'未设置'):value(profile[0],f.key)||'未设置'}</span></div>)}</EncryptedProfileFields>:<><h2 className="font-semibold">{profiles[selectedProfile].label}</h2>{profiles[selectedProfile].fields.map(f=><div key={f.key} className="flex justify-between gap-4 text-sm"><span className="shrink-0 text-stone-500">{f.label}</span><span className="min-w-0 break-words text-right">{f.type==='boolean'?(profile[0]?.[f.key]===true?'是':profile[0]?.[f.key]===false?'否':'未设置'):value(profile[0],f.key)||'未设置'}</span></div>)}</>}</div>}
      </Card>
      {space&&<RecordContent key={space+':'+thing.id} spaceId={space} modelKey="managed_thing" recordId={thing.id} writable={writable&&!busy&&!draft&&!taskBusy} />}
      </div>
      {plansVisited&&<div role="tabpanel" hidden={tab!=='plans'}>
      <Card className="space-y-3 p-5"><div className="flex justify-between"><h2 className="font-semibold">维护计划</h2>{writable&&<Button disabled={!canEdit||planLoading||!!planError||!!draft} onClick={()=>openPlan()}>新增计划</Button>}</div>{plans.map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3"><div className="min-w-0 flex-1 break-words"><p>{p.name}</p><p className="text-xs text-stone-500">{statuses[p.status??'']} · {value(p,'firstDueDate')||'未设置日期'} · {describeRule((p.recurrence??null) as Rule|null)}</p></div>{writable&&<div className="flex flex-wrap justify-end gap-2"><Button disabled={!canEdit||planLoading||!!planError||!!draft} onClick={()=>openPlan(p)}>编辑</Button>{p.status!=='retired'&&<Button disabled={!canEdit||planLoading||!!planError||!!draft} onClick={()=>void setLifecycle('maintenance_plan',p,p.status==='active'?'paused':'active')}>{p.status==='active'?'暂停':'恢复'}</Button>}{p.status!=='retired'&&<Button disabled={!canEdit||planLoading||!!planError||!!draft} onClick={()=>void setLifecycle('maintenance_plan',p,'retired')}>退役</Button>}</div>}</div>)}{planError&&<p role="alert" className="text-sm text-amber-800">{planError} <Button onClick={()=>setPlanRevision(v=>v+1)}>重试</Button></p>}{planLoading&&<p className="text-sm text-stone-500">加载中…</p>}{!planLoading&&!planError&&!plans.length&&<p className="text-sm text-stone-500">暂无维护计划</p>}</Card></div>}
      {tasksVisited&&<div role="tabpanel" hidden={tab!=='tasks'}>
      <Card className="space-y-2 p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">维护任务</h2>{writable&&<Button disabled={!canEdit||tasksLoading||!!taskError||!!draft} onClick={()=>{setFormError('');setDraft(draftFor('task',taskFields,undefined,{subject:{kind:'record',modelKey:'managed_thing',recordId:thing.id},assigneePersonIds:[]}));}}>新增任务</Button>}</div>{taskError?<p role="alert" className="text-sm text-amber-800">{taskError} <Button onClick={()=>setTaskRevision(v=>v+1)}>重试</Button></p>:tasks.map(t=><div key={t.id} className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3"><div className="min-w-0 flex-1"><p className={t.status==='completed'?'line-through text-stone-500':''}>{t.name}</p><p className="text-xs text-stone-500">{value(t,'dueDate')||'无截止日期'} · {t.status==='pending'?'待完成':t.status==='completed'?'已完成':'已取消'}{t.recurrenceOccurrenceId?' · 周期生成':''}</p></div>{writable&&<div className="flex flex-wrap justify-end gap-2">{(t.status==='completed'||t.status==='cancelled')?<Button disabled={!canEdit||tasksLoading||!!taskError||!!draft} onClick={()=>void actOnTask(t,'reopen')}>重新打开</Button>:<><Button disabled={!canEdit||tasksLoading||!!taskError||!!draft} onClick={()=>void actOnTask(t,'complete')}>完成</Button><Button disabled={!canEdit||tasksLoading||!!taskError||!!draft} onClick={()=>void actOnTask(t,'cancel')}>取消</Button>{Boolean(t.recurrenceOccurrenceId)&&<Button disabled={!canEdit||tasksLoading||!!taskError||!!draft} onClick={()=>void actOnTask(t,'skip-occurrence')}>跳过本次</Button>}</>}</div>}</div>)}{tasksLoading&&<p className="text-sm text-stone-500">加载中…</p>}{!tasksLoading&&!taskError&&!tasks.length&&<p className="text-sm text-stone-500">暂无关联任务</p>}<Link to="/tasks" className="text-sm text-emerald-700">查看家庭待办</Link></Card>
      </div>}
    </>}

    {draft&&<RecordEditorModal title={(draft.row?'编辑':'新增')+(draft.model==='managed_thing'?'物品':draft.model==='thing_type'?'类型':draft.model==='maintenance_plan'?'维护计划':draft.model==='task'?'维护任务':profiles[draft.model].label)} busy={busy} onClose={closeDraft} onSubmit={save} error={(partial?'物品基本信息已保存；以下是剩余档案操作。 ':'')+(uncertain?'提交结果不确定，请关闭后刷新核对，避免重复创建。 ':'' )+formError} submitDisabled={!canEdit||uncertain||crypto.unlocking||secretLoading}>
      <fieldset disabled={partial} className="min-w-0 space-y-4">
      {space&&(draft.model==='managed_thing'||draft.model==='thing_type')&&<RecordTitleField label={draft.model==='managed_thing'?'物品名称 *':'类型名称 *'} icon={draft.icon} original={draft.row?.presentation?.icon} spaceId={space} modelKey={draft.model} recordId={draft.row?.id} disabled={busy||partial} onIconChange={icon=>setDraft(d=>d?{...d,icon}:null)}>
        <input className={input} required maxLength={draft.model==='managed_thing'?150:100} value={String(draft.data.name??'')} onChange={e=>update('name',e.target.value)}/>
      </RecordTitleField>}
      <Fields fields={fieldsFor(draft.model).filter(f=>!((draft.model==='managed_thing'||draft.model==='thing_type')&&f.key==='name'))} draft={draft} set={update}/>
      {draft.model==='managed_thing'&&<><Select label="类型（选填）" value={String(draft.data.typeRef??'')} disabled={!!draft.row?.typeRef||partial} onChange={chooseType} options={[{value:'',label:'未分类'},...types.filter(t=>t.status==='active'||t.id===draft.data.typeRef).map(t=>({value:t.id,label:t.name??'未命名'})),...(draft.row?.typeRef&&!types.some(t=>t.id===draft.row?.typeRef)?[{value:draft.row.typeRef,label:'类型不可用'}]:[])]}/>{draft.row?.typeRef?<p className="text-xs text-stone-500">已分类物品暂不支持更换类型，以保留专属档案。</p>:<p className="text-xs text-stone-500">可以先保存物品，之后再补充类型。</p>}{renderStatus(['active','inactive','lost','disposed','retired'])}{people('ownerPersonIds')}</>}
      </fieldset>
      {draft.model==='managed_thing'&&profileDraft&&<div className="space-y-3 border-t border-stone-100 pt-4"><h3 className="font-semibold">{profiles[profileDraft.model as ProfileModel].label}</h3><Fields fields={fieldsFor(profileDraft.model).map(f=>({...f,required:!!f.required&&(!!profileDraft.row||Object.values(profileDraft.data).some(v=>v!==null&&v!==''&&v!==undefined)||secretChanged||files.length>0)}))} draft={profileDraft} set={updateProfile}/>{(profileDraft.model==='credential_profile'||profileDraft.model==='online_account_profile')&&<div className="space-y-3"><div className="flex items-center justify-between text-sm"><EncryptedFieldLabel>{profileDraft.model==='credential_profile'?'证件号':'账号密码'}</EncryptedFieldLabel>{crypto.unlocked?<Button variant="ghost" onClick={crypto.lock}><LockOpen className="size-4"/>锁定</Button>:null}</div>{crypto.unlocked?<><input className={input} type="text" autoComplete="off" autoCorrect="off" spellCheck={false} aria-label={profileDraft.model==='credential_profile'?'证件号':'账号密码'} disabled={secretLoading||!!secretReadError} placeholder={secretLoading?'正在解密…':'选填'} value={secret} onChange={e=>{setSecret(e.target.value);setSecretChanged(true);sensitiveInvalidated.current=false;}}/>{secretReadError&&<p role="alert" className="text-xs text-red-700">{secretReadError}</p>}{secretChanged&&!secret&&typeof secretWire==='string'&&<p className="text-xs text-amber-800">保存时将清除原值。</p>}</>:<><p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-500">{typeof profileDraft.row?.[profileDraft.model==='credential_profile'?'credentialNumber':'password']==='string'?'••••••••••':'未设置'}</p><div className="flex items-center gap-2"><input className={input} type="password" autoComplete="off" placeholder="空间密码" value={password} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void unlockEditor();}}} onChange={e=>setPassword(e.target.value)}/><Button disabled={!password||crypto.unlocking||busy} onClick={()=>void unlockEditor()}>解锁</Button></div></>}{profileDraft.model==='credential_profile'&&<div className="space-y-2"><p className="text-sm font-medium"><EncryptedFieldLabel>证件扫描件</EncryptedFieldLabel></p>{Array.isArray(profileDraft.row?.documents)&&(profileDraft.row.documents as string[]).map((id,index)=><div key={id} className="flex items-center gap-3 rounded-xl border border-stone-100 bg-stone-50 p-3 text-sm"><FileText className="size-5 shrink-0 text-stone-500"/><div className="min-w-0 flex-1"><p className={removedDocs.includes(id)?'line-through text-stone-500':'font-medium'}>扫描件 {index+1}</p><p className="text-xs text-stone-500">{removedDocs.includes(id)?'保存后移除':'已保存 · 加密附件'}</p></div>{crypto.unlocked&&<Button variant="ghost" onClick={()=>{setRemovedDocs(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);sensitiveInvalidated.current=false;}}>{removedDocs.includes(id)?'撤销':'移除'}</Button>}</div>)}<FileUploadField label="添加证件扫描件" files={files} multiple locked={!crypto.unlocked} disabled={busy} maxFiles={100-(Array.isArray(profileDraft.row?.documents)?profileDraft.row.documents.length-removedDocs.length:0)} hint="单个文件最大 100 MB · 保存时在本机加密上传" onChange={next=>{setFiles(next);sensitiveInvalidated.current=false;}}/></div>}{unlockError&&<p role="alert" className="text-sm text-amber-800">{unlockError}</p>}{sensitiveInvalidated.current&&<Button variant="ghost" onClick={()=>{sensitiveInvalidated.current=false;setUnlockError('');}}>不保存已清除的加密输入</Button>}</div>}</div>}
      {draft.model==='thing_type'&&<><Select label="专属档案" value={String(draft.data.profileModelKey??'')} disabled={!!draft.row} onChange={v=>update('profileModelKey',v||null)} options={[{value:'',label:'无'},...Object.entries(profiles).map(([value,p])=>({value,label:p.label}))]}/>{renderStatus(['active','inactive'])}</>}
      {draft.model==='maintenance_plan'&&<>{renderStatus(['active','paused','retired'])}{people('assigneePersonIds')}<RecurrenceEditor value={(draft.data.recurrence??null) as Rule|null} firstDate={String(draft.data.firstDueDate??'')} onChange={v=>update('recurrence',v)} disabled={busy}/></>}
      {draft.model==='task'&&people('assigneePersonIds')}
    </RecordEditorModal>}
  </div>;
}
