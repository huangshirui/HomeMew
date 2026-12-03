import { RefreshButton } from './ui/refresh-button';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronDown, ChevronUp, FileText, Link as LinkIcon, Download, Pencil, Plus, GripVertical, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import { useToast } from './ui/toast';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { FileUploadField } from './ui/file-upload-field';
import { contentReorderPlan, nextContentOrder, projectContentOrder, contentOrderDiff, createContentOrderDebouncer } from '../lib/content-order.mjs';
import { markContentPending } from '../lib/content-pending';
import { ApiError, apiRequest } from '../lib/api-client';
import { householdErrorMessage } from '../lib/user-facing-error';

type Entry={localKey?:string;id:string;createdAt:string;type:'text'|'link'|'file';title:string|null;value:string|{url:string}|{fileId:string;name:string;contentType:string;size:number};version:number;sortOrder:number};
type Page={items:Entry[];nextCursor:string|null};
type Upload={id:string;destination:string;upload:{method:string;url:string;headers:Record<string,string>}};
type FileInfo={id:string;name:string;url:string};
const pageSize=20;
const ordered=(items:Entry[])=>[...items].sort((a,b)=>a.sortOrder-b.sortOrder||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
type ContentProps={spaceId:string;modelKey:string;recordId:string;writable:boolean;defaultExpanded?:boolean;title?:string};
const imageTypes=new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif']);
type Draft={type:Entry['type'];title:string;text:string;file:File|null;fileReady:boolean;error?:string;locked?:boolean};
const blank=(type:Entry['type']):Draft=>({type,title:'',text:'',file:null,fileReady:false});
const rowKey=(e:Entry)=>e.localKey??e.id;
const asDraft=(e:Entry):Draft=>({...blank(e.type),title:e.title??'',text:typeof e.value==='string'?e.value:'url' in e.value?e.value.url:''});
const field='min-w-0 w-full rounded-md bg-transparent px-2 py-1 text-sm outline-none focus:bg-white focus:ring-1 focus:ring-emerald-500';
const authority=(e:unknown)=>e instanceof ApiError&&[401,403,404].includes(e.status??0);
const fail=(error:unknown)=>householdErrorMessage(error,'补充内容操作失败，请重试。');
function signedR2(value:string):string{
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||!(/^[0-9a-f]{32}\.r2\.cloudflarestorage\.com$/u.test(u.hostname)))throw new Error('文件传输地址无效');
  return u.href;
}
function linkUrl(value:string):string{
  const u=new URL(value);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw new Error('请输入有效的 HTTP(S) 链接');return u.href;
}
const post=(data:unknown):RequestInit=>({method:'POST',body:JSON.stringify(data)});
/** Only trusted raster MIME types; fetch signed URL when nearing viewport, never inline SVG/HTML. */
function ContentImage({root,entry}:{root:string;entry:Entry}){
  const ref=useRef<HTMLDivElement>(null),[near,setNear]=useState(false),[src,setSrc]=useState(''),[failed,setFailed]=useState(false);
  useEffect(()=>{const node=ref.current;if(!node)return;const observer=new IntersectionObserver(items=>{if(items.some(x=>x.isIntersecting)){setNear(true);observer.disconnect();}},{rootMargin:'300px'});observer.observe(node);return()=>observer.disconnect();},[]);
  useEffect(()=>{if(!near||typeof entry.value==='string'||!('fileId' in entry.value))return;let live=true,url='';const abort=new AbortController();const fileId=entry.value.fileId;
    void (async()=>{try{const info=await apiRequest<FileInfo>(root+'/'+encodeURIComponent(entry.id)+'/file-download',{method:'POST',signal:abort.signal});if(!live||info.id!==fileId)throw new Error('文件响应不匹配');
      const res=await fetch(signedR2(info.url),{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:abort.signal});if(!res.ok)throw new Error('图片加载失败');const blob=await res.blob();if(!imageTypes.has(blob.type))throw new Error('图片类型不支持');if(live){url=URL.createObjectURL(blob);setSrc(url);}
    }catch{if(live)setFailed(true);}})();return()=>{live=false;abort.abort();if(url)URL.revokeObjectURL(url);};
  },[near,root,entry.id]);
  return <div ref={ref} className="min-h-20 overflow-hidden rounded-xl bg-stone-50">{src?<img src={src} loading="lazy" decoding="async" alt={entry.title??'补充图片'} className="max-h-[65vh] w-auto max-w-full object-contain"/>:<p className="p-4 text-sm text-stone-500">{failed?'图片加载失败，可下载原文件。':'图片加载中…'}</p>}</div>;
}
export function RecordContent(props:ContentProps){return <ContentDocument key={JSON.stringify([props.spaceId,props.modelKey,props.recordId])} {...props}/>;}
function ContentDocument({spaceId,modelKey,recordId,writable,defaultExpanded=false,title='补充内容'}:ContentProps){
  const toast=useToast();
  const [expanded,setExpanded]=useState(defaultExpanded),[started,setStarted]=useState(defaultExpanded),[editing,setEditing]=useState(false);
  const sentinel=useRef<HTMLDivElement>(null);
  const root='/api/lifespace/core/v1/spaces/'+encodeURIComponent(spaceId)+'/models/'+encodeURIComponent(modelKey)+'/records/'+encodeURIComponent(recordId)+'/content';
  const [entries,setEntries]=useState<Entry[]>([]),[cursor,setCursor]=useState<string|null>(null),[drafts,setDrafts]=useState<Record<string,Draft>>({}),[error,setError]=useState(''),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[saving,setSaving]=useState<string|null>(null),[revision,setRevision]=useState(0);
  const entriesRef=useRef<Entry[]>([]),draftsRef=useRef<Record<string,Draft>>({}),owner=useRef({}),generation=useRef(0),paging=useRef(false),mutation=useRef(false),writableRef=useRef(writable),composing=useRef(new Set<string>());
  writableRef.current=writable;
  const [ordering,setOrdering]=useState(false);
  const orderView=useRef<Entry[]|null>(null),orderDebouncer=useRef(createContentOrderDebouncer());
  const dirty=Object.keys(drafts).length>0, pending=dirty||busy||ordering||!!saving;
  const [drag,setDrag]=useState<{source:string;target:string;after:boolean}|null>(null);
  const [shownTitles,setShownTitles]=useState<string[]>([]),[replaceFiles,setReplaceFiles]=useState<string[]>([]);
  const dragRef=useRef<{source:string;target:string;after:boolean}|null>(null);
  function syncPending(){markContentPending(owner.current,Object.keys(draftsRef.current).length>0||mutation.current);}
  function replaceEntries(next:Entry[]){entriesRef.current=ordered(next);setEntries(entriesRef.current);}
  function replaceDrafts(next:Record<string,Draft>){draftsRef.current=next;setDrafts(next);syncPending();}
  function putDraft(key:string,draft:Draft){replaceDrafts({...draftsRef.current,[key]:draft});}
  function clearDraft(key:string){const next={...draftsRef.current};delete next[key];replaceDrafts(next);}
  function begin(){if(mutation.current)return false;mutation.current=true;syncPending();return true;}
  function end(){mutation.current=false;syncPending();}
  useEffect(()=>()=>{generation.current++;orderDebouncer.current.cancel();markContentPending(owner.current,false);},[]);
  function denied(){if(orderView.current){orderView.current=null;orderDebouncer.current.cancel();end();setOrdering(false);setBusy(false);}composing.current.clear();replaceDrafts({});replaceEntries([]);setCursor(null);setEditing(false);setShownTitles([]);setReplaceFiles([]);}
  useEffect(()=>{if(!started)return;let live=true;generation.current++;setLoading(true);setError('');
    apiRequest<Page>(root+'?limit='+pageSize).then(p=>{if(live){replaceEntries(p.items);setCursor(p.nextCursor);}}).catch(e=>{if(live){if(authority(e))denied();setError(fail(e));}}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;generation.current++;};
  },[root,revision,started]);
  function refresh(){if(Object.keys(draftsRef.current).length||mutation.current)return;setRevision(x=>x+1);}
  async function more(){if(!cursor||pending||loading||paging.current)return;paging.current=true;const g=generation.current;setLoading(true);setError('');try{const p=await apiRequest<Page>(root+'?limit='+pageSize+'&cursor='+encodeURIComponent(cursor));if(g===generation.current){replaceEntries([...entriesRef.current,...p.items.filter(n=>!entriesRef.current.some(o=>o.id===n.id))]);setCursor(p.nextCursor);}}catch(e){if(g===generation.current){if(authority(e))denied();setError(fail(e));}}finally{paging.current=false;if(g===generation.current)setLoading(false);}}
  useEffect(()=>{const node=sentinel.current;if(!expanded||editing||!cursor||loading||pending||error||!node)return;const observer=new IntersectionObserver(items=>{if(items.some(x=>x.isIntersecting))void more();},{rootMargin:'250px'});observer.observe(node);return()=>observer.disconnect();},[expanded,editing,cursor,loading,pending,error]);
  function valid(d:Draft,entry?:Entry){
    if(d.error||d.locked)return false;
    if(d.type==='file')return d.file?d.fileReady:!!entry;
    if(!d.text.trim())return false;
    if(d.type==='link'){try{linkUrl(d.text.trim());}catch{return false;}}
    return true;
  }
  function change(key:string,entry:Entry|undefined,patch:Partial<Draft>){
    const current=draftsRef.current[key]??(entry?asDraft(entry):undefined);
    if(!current||current.locked||loading||busy||!writableRef.current)return;
    const next={...current,...patch,error:undefined};
    putDraft(key,next);
  }
  async function uploadFile(file:File,g:number){
    if(file.size<1||file.size>100*1024*1024)throw new Error('请选择不超过 100 MiB 的文件');
    const ensure=()=>{if(g!==generation.current||!writableRef.current)throw new Error('已离开当前内容或写权限不可用');};
    const mime=file.type||'application/octet-stream';
    const upload=await apiRequest<Upload>(root+'/file-uploads',post({name:file.name,contentType:mime,size:file.size}));
    if(upload.destination!=='native'||upload.upload.method!=='PUT'||!/^upl_[a-f0-9]{32}$/u.test(upload.id)||upload.upload.headers['content-type']!==mime)throw new Error('文件上传协议不匹配');
    ensure();
    const put=await fetch(signedR2(upload.upload.url),{method:'PUT',body:file,headers:{'content-type':mime},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    if(!put.ok)throw new Error('文件传输失败');
    ensure();
    const info=await apiRequest<{id:string}>(root+'/file-uploads/'+upload.id+'/complete',{method:'POST'});
    if(!/^fil_[a-f0-9]{32}$/u.test(info.id))throw new Error('文件完成响应无效');
    ensure();return {fileId:info.id};
  }
  async function saveNext(){
    if(!writableRef.current||loading||mutation.current||paging.current)return;
    const item=Object.entries(draftsRef.current).find(([key,d])=>!composing.current.has(key)&&valid(d,entriesRef.current.find(e=>rowKey(e)===key)));
    if(!item||!begin())return;
    const [key,d]=item,entry=entriesRef.current.find(e=>rowKey(e)===key),g=generation.current;
    setSaving(key);
    try{
      const label=d.title.trim()||null;
      let value:unknown=d.type==='text'?d.text:d.type==='link'?{url:linkUrl(d.text.trim())}:undefined;
      if(d.file)value=await uploadFile(d.file,g);
      if(g!==generation.current||!writableRef.current)throw new Error('已离开当前内容或写权限不可用');
      const fields:Record<string,unknown>={};
      if(!entry||label!==entry.title)fields.title=label;
      if(value!==undefined&&(!entry||d.type==='file'||JSON.stringify(value)!==JSON.stringify(entry.value)))fields.value=value;
      let saved=entry;
      if(!entry)saved=await apiRequest<Entry>(root,post({type:d.type,...fields,sortOrder:nextContentOrder(entriesRef.current)}));
      else if(Object.keys(fields).length)saved=await apiRequest<Entry>(root+'/'+encodeURIComponent(entry.id),{method:'PATCH',body:JSON.stringify({version:entry.version,...fields})});
      if(g!==generation.current)return;
      if(!saved||!saved.id||!Number.isInteger(saved.version))throw new Error('保存结果无法确认');
      replaceEntries([...entriesRef.current.filter(e=>e.id!==saved!.id),{...saved,localKey:key}]);
      const latest=draftsRef.current[key];
      // A response acknowledges exactly the captured draft, never newer keystrokes.
      if(latest===d)clearDraft(key);
      else if(latest&&d.file&&latest.file===d.file)putDraft(key,{...latest,file:null,fileReady:false});
      if(d.file)setReplaceFiles(old=>old.filter(k=>k!==key));
    }catch(e){
      if(g===generation.current){
        if(authority(e)){denied();setError(fail(e));}
        else{
          const latest=draftsRef.current[key];
          const locked=!(e instanceof ApiError)||!e.status||e.status>=500||e.status===409;
          if(latest)putDraft(key,{...latest,error:locked?'保存结果未确认或内容已被修改；请保留输入并核对后刷新，不能直接重复提交。':fail(e),locked});
        }
      }
    }finally{if(g===generation.current){end();setSaving(null);}}
  }
  // Debounce all pending block edits; serialize mutations and rebase on the
  // acknowledged entry version before sending any subsequent edit.
  useEffect(()=>{
    if(!editing||!writable||loading||busy||saving||!dirty)return;
    const timer=window.setTimeout(()=>void saveNext(),650);
    return()=>window.clearTimeout(timer);
  },[drafts,editing,writable,loading,busy,saving,dirty]);
  function discard(key:string){
    if(mutation.current||!window.confirm('放弃这条未保存的修改？'))return;
    const locked=draftsRef.current[key]?.locked;
    composing.current.delete(key);clearDraft(key);setReplaceFiles(old=>old.filter(k=>k!==key));
    if(locked){setError('请核对服务器上的内容后再继续编辑。');if(!Object.keys(draftsRef.current).length)refresh();}
  }
  function add(type:Entry['type']){
    if(!writable||loading||mutation.current||cursor||error||Object.keys(draftsRef.current).some(key=>!entriesRef.current.some(e=>rowKey(e)===key)))return;
    putDraft('new:'+crypto.randomUUID(),blank(type));
  }
  async function remove(entry:Entry){
    if(!writable||pending||loading||!window.confirm('删除这条内容？')||!begin())return;
    const g=generation.current;setBusy(true);setError('');
    try{await apiRequest(root+'/'+encodeURIComponent(entry.id),{method:'DELETE',body:JSON.stringify({version:entry.version})});if(g===generation.current){replaceEntries(entriesRef.current.filter(o=>o.id!==entry.id));toast('已删除');}}
    catch(e){if(g===generation.current){if(authority(e))denied();setError(fail(e)+'；请刷新核对。');}}finally{if(g===generation.current){end();setBusy(false);}}
  }
  function reorder(source:string,target:string,after:boolean){
    if(!editing||!writableRef.current||Object.keys(draftsRef.current).length||loading||paging.current||cursor||error||(mutation.current&&!orderView.current))return;
    const base=orderView.current??entriesRef.current;
    let plan;
    try{plan=contentReorderPlan(base,source,target,after);}catch(e){setError(fail(e));return;}
    if(!plan.length)return;
    const pendingOrder=orderView.current!==null;
    if(!pendingOrder&&!begin())return;
    // Keep the optimistic view separate from acknowledged ranks and versions.
    orderView.current=ordered(projectContentOrder(base,plan));
    setEntries(orderView.current);
    if(!pendingOrder){setOrdering(true);setBusy(true);}
    const g=generation.current;
    orderDebouncer.current.schedule(()=>persistReorders(g));
  }
  function finishReorder(){
    orderDebouncer.current.cancel();orderView.current=null;setEntries(entriesRef.current);
    end();setOrdering(false);setBusy(false);
  }
  async function persistReorders(g:number){
    if(g!==generation.current||!orderView.current)return;
    const desired=orderView.current;
    try{
      if(!writableRef.current)throw new Error('写权限或编辑状态已变化');
      // Replan against acknowledged versions, never replay intermediate drops.
      const plan=contentOrderDiff(entriesRef.current,desired);
      for(const step of plan){
        if(g!==generation.current||!orderView.current)return;
        // Another drop superseded the plan. Finish the in-flight request only;
        // the debouncer will flush the latest desired order after its deadline.
        if(orderView.current!==desired)return;
        if(!writableRef.current)throw new Error('写权限或编辑状态已变化');
        const saved=await apiRequest<Entry>(root+'/'+encodeURIComponent(step.id),{method:'PATCH',body:JSON.stringify({version:step.version,sortOrder:step.sortOrder})});
        if(g!==generation.current||!orderView.current)return;
        if(!saved||saved.id!==step.id||saved.version!==step.version+1||saved.sortOrder!==step.sortOrder)throw new Error('排序结果无法确认');
        const old=entriesRef.current.find(e=>e.id===saved.id);
        entriesRef.current=ordered([...entriesRef.current.filter(e=>e.id!==saved.id),{...saved,localKey:old?.localKey}]);
      }
      if(g===generation.current&&orderView.current===desired){
        if(!entriesRef.current.every((entry,i)=>entry.id===desired[i]?.id)||entriesRef.current.length!==desired.length)throw new Error('排序结果不一致');
        finishReorder();
      }
    }catch(e){if(g===generation.current&&orderView.current){
      if(authority(e))denied();
      else finishReorder();
      setError('排序未完全确认；已成功的修改会保留。请刷新核对后再排序。'+fail(e));
    }}
  }
  const canReorder=editing&&writable&&!dirty&&!saving&&(!busy||ordering)&&!loading&&!cursor&&!error;
  function startDrag(e:PointerEvent<HTMLButtonElement>,source:string){
    if(!canReorder||e.button!==0)return;
    e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
    const next={source,target:source,after:false};dragRef.current=next;setDrag(next);
  }
  function moveDrag(e:PointerEvent<HTMLButtonElement>){
    const current=dragRef.current;if(!current)return;
    const node=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-content-entry]');
    const target=node?.dataset.contentEntry;
    if(target&&node){const rect=node.getBoundingClientRect();const next={source:current.source,target,after:e.clientY>rect.top+rect.height/2};dragRef.current=next;setDrag(next);}else{const next={source:current.source,target:current.source,after:false};dragRef.current=next;setDrag(next);}
    if(e.clientY<60)window.scrollBy(0,-20);else if(e.clientY>window.innerHeight-60)window.scrollBy(0,20);
  }
  function stopDrag(commit:boolean){
    const current=dragRef.current;dragRef.current=null;setDrag(null);
    if(commit&&current&&current.source!==current.target)void reorder(current.source,current.target,current.after);
  }
  async function download(entry:Entry){if(pending||loading||entry.type!=='file'||typeof entry.value==='string'||!('fileId' in entry.value))return;const g=generation.current;try{
    const result=await apiRequest<FileInfo>(root+'/'+encodeURIComponent(entry.id)+'/file-download',{method:'POST'});
    if(result.id!==entry.value.fileId)throw new Error('文件响应不匹配');
    const res=await fetch(signedR2(result.url),{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
    if(!res.ok)throw new Error('文件下载失败');const blob=await res.blob();if(g!==generation.current)return;
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=entry.value.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){if(g===generation.current){if(authority(e))denied();setError(fail(e));}}}
  const blocks=[...entries.map(entry=>({key:rowKey(entry),entry:entry as Entry|undefined})),...Object.keys(drafts).filter(key=>!entries.some(e=>rowKey(e)===key)).map(key=>({key,entry:undefined}))];
  const savingLabel=saving||busy?'正在保存…':dirty?'有未保存修改':error?'待刷新核对':'已保存';
  const adding=Object.keys(drafts).some(key=>!entries.some(e=>rowKey(e)===key));
  return <Card className="space-y-3 p-5"><div className="flex items-center justify-between gap-2"><button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left font-semibold" aria-expanded={expanded} disabled={pending} onClick={()=>{setExpanded(v=>!v);setStarted(true);}}><FileText className="size-4 text-stone-500"/>{title}{expanded?<ChevronUp className="ml-auto size-4"/>:<ChevronDown className="ml-auto size-4"/>}</button>{expanded&&<RefreshButton label={'刷新'+title} loading={loading} disabled={pending} onRefresh={refresh}/>}{expanded&&writable&&<Button variant="ghost" disabled={loading||pending} onClick={()=>{setEditing(v=>!v);setShownTitles([]);setReplaceFiles([]);}}>{editing?'完成':<><Pencil className="size-4"/>编辑</>}</Button>}</div>
    {expanded&&<>{editing&&<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500"><span>直接编辑，自动保存 · 此处不加密，请勿录入敏感信息</span><span role="status" aria-live="polite" className={dirty?'text-amber-700':''}>{savingLabel}</span></div>}
    <div className="space-y-3 text-sm leading-7">{blocks.map(({key,entry},index)=>{
      const d=drafts[key]??(entry?asDraft(entry):undefined);if(!d)return null;
      const inline=editing&&writable;
      const marker=entry&&drag?.target===entry.id&&drag.source!==entry.id?(drag.after?' border-b-2 border-b-emerald-500':' border-t-2 border-t-emerald-500'):'';
      const file=entry&&typeof entry.value!=='string'&&'fileId'in entry.value?entry.value:null;
      return <article key={key} data-content-entry={entry?.id} className={'group relative flex min-w-0 gap-1 rounded-md '+marker+(inline?' hover:bg-stone-50':'')}>
        {inline&&entry&&<div className="flex shrink-0 flex-col items-center gap-1 pt-1">
          <button type="button" aria-label="拖动排序" title="拖动排序" disabled={!canReorder} className="touch-none cursor-grab rounded p-1 text-stone-400 hover:bg-stone-100 disabled:cursor-default disabled:opacity-30" onPointerDown={e=>startDrag(e,entry.id)} onPointerMove={moveDrag} onPointerUp={()=>stopDrag(true)} onPointerCancel={()=>stopDrag(false)} onLostPointerCapture={()=>stopDrag(false)}><GripVertical className="size-4"/></button>
          <button type="button" aria-label="上移" disabled={!canReorder||index===0} className="rounded p-1 text-stone-400 disabled:opacity-30" onClick={()=>{const target=entries[index-1];if(target)void reorder(entry.id,target.id,false);}}><ArrowUp className="size-3"/></button>
          <button type="button" aria-label="下移" disabled={!canReorder||index===entries.length-1} className="rounded p-1 text-stone-400 disabled:opacity-30" onClick={()=>{const target=entries[index+1];if(target)void reorder(entry.id,target.id,true);}}><ArrowDown className="size-3"/></button>
        </div>}
        <div className="min-w-0 flex-1 space-y-1">
          {inline&&(d.title||shownTitles.includes(key))?<input aria-label="内容标题" autoFocus={shownTitles.includes(key)&&!d.title} onFocus={()=>setShownTitles(old=>old.includes(key)?old:[...old,key])} placeholder="标题（选填）" className={field+' font-semibold'} maxLength={160} value={d.title} disabled={busy||loading||saving===key&&d.type==='file'} readOnly={d.locked} onCompositionStart={()=>composing.current.add(key)} onCompositionEnd={e=>{composing.current.delete(key);change(key,entry,{title:e.currentTarget.value});}} onChange={e=>change(key,entry,{title:e.target.value})}/>:entry?.title&&<h3 className="break-words font-semibold">{entry.title}</h3>}
          {inline&&d.type!=='file'?<textarea aria-label={d.type==='link'?'链接地址':'内容'} autoFocus={!entry} placeholder={d.type==='link'?'https://…':'输入内容…'} className={field+' min-h-10 resize-y [field-sizing:content]'} rows={d.type==='link'?1:2} maxLength={d.type==='link'?2048:20000} value={d.text} disabled={busy||loading} readOnly={d.locked} onCompositionStart={()=>composing.current.add(key)} onCompositionEnd={e=>{composing.current.delete(key);change(key,entry,{text:e.currentTarget.value});}} onChange={e=>change(key,entry,{text:e.target.value})}/>:<>
            {entry?.type==='text'&&typeof entry.value==='string'&&<p className="whitespace-pre-wrap break-words">{entry.value}</p>}
            {entry?.type==='link'&&typeof entry.value!=='string'&&'url'in entry.value&&/^https?:\/\//i.test(entry.value.url)&&<a className="flex items-center gap-2 break-all text-emerald-700" href={entry.value.url} target="_blank" rel="noopener noreferrer"><LinkIcon className="size-4 shrink-0"/>{entry.value.url}</a>}
          </>}
          {entry&&file&&<>{imageTypes.has(file.contentType)&&<ContentImage key={entry.id+':'+file.fileId} root={root} entry={entry}/>}<button type="button" disabled={pending||loading} onClick={()=>void download(entry)} className="flex w-full items-center gap-3 rounded-xl bg-stone-50 p-3 text-left"><FileText className="size-5 shrink-0 text-stone-500"/><span className="min-w-0 flex-1 break-words">{file.name}</span><Download className="size-4 shrink-0 text-stone-500"/></button></>}
          {inline&&d.type==='file'&&(!entry||replaceFiles.includes(key)||!!d.file)?<><FileUploadField label={entry?'替换文件':'选择文件'} files={d.file?[d.file]:[]} disabled={busy||loading||saving===key||d.locked} onChange={files=>change(key,entry,{file:files[0]??null,fileReady:false})}/>{d.file&&!d.fileReady&&<Button disabled={busy||!!saving||d.locked} onClick={()=>change(key,entry,{fileReady:true})}>上传并保存</Button>}</>:inline&&file&&<Button variant="ghost" disabled={pending||loading} onClick={()=>setReplaceFiles(old=>[...old,key])}>替换文件</Button>}
          {inline&&!d.title&&!shownTitles.includes(key)&&<button type="button" className="text-xs text-stone-400 hover:text-stone-700 focus-visible:text-stone-700" disabled={loading||busy} onClick={()=>setShownTitles(old=>[...old,key])}>＋ 标题</button>}
          {drafts[key]&&<div className="flex flex-wrap items-center gap-2 text-xs text-stone-500"><span role="status">{saving===key?'正在保存…':d.error?d.error:valid(d,entry)?'等待保存…':'尚未完成内容'}</span>{d.error&&!d.locked&&<Button variant="ghost" disabled={!!saving||busy} onClick={()=>change(key,entry,{error:undefined})}>重试</Button>}<Button variant="ghost" disabled={!!saving||busy} onClick={()=>discard(key)}>放弃修改</Button></div>}
        </div>
        {inline&&entry&&!drafts[key]&&<Button variant="ghost" size="icon" aria-label="删除内容" disabled={pending||loading} onClick={()=>void remove(entry)}><Trash2 className="size-4"/></Button>}
      </article>;
    })}</div>
    {error&&<div role="alert" className="text-sm text-amber-800">{error} <Button variant="ghost" disabled={pending||loading} onClick={refresh}>刷新核对</Button></div>}
    {loading&&<div className="space-y-2 animate-pulse"><div className="h-3 w-3/4 rounded bg-stone-100"/><div className="h-3 w-1/2 rounded bg-stone-100"/></div>}
    {!loading&&!error&&!blocks.length&&<p className="text-sm text-stone-500">暂无{title}</p>}
    {cursor&&<div ref={sentinel}><Button variant="ghost" disabled={loading||pending} onClick={()=>void more()}>加载更多</Button>{editing&&<span className="text-xs text-stone-500">加载全部内容后可拖动排序、在末尾添加</span>}</div>}
    {editing&&writable&&<div className="flex flex-wrap gap-1 border-t border-stone-100 pt-2">{([['text','文字'],['link','链接'],['file','文件 / 图片']] as const).map(([type,label])=><Button key={type} variant="ghost" disabled={busy||!!saving||loading||!!cursor||!!error||adding} onClick={()=>add(type)}><Plus className="size-4"/>{label}</Button>)}</div>}
    </>}
  </Card>;
}
