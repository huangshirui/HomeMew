import { RefreshButton } from './ui/refresh-button';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, FileText, Link as LinkIcon, Download, Pencil, Plus } from 'lucide-react';
import { useToast } from './ui/toast';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { FileUploadField } from './ui/file-upload-field';
import { RecordEditorModal } from './ui/record-editor-modal';
import { apiRequest } from '../lib/api-client';
import { householdErrorMessage } from '../lib/user-facing-error';

type Entry={id:string;createdAt:string;type:'text'|'link'|'file';title:string|null;value:string|{url:string}|{fileId:string;name:string;contentType:string;size:number};version:number;sortOrder:number};
type Page={items:Entry[];nextCursor:string|null};
type Upload={id:string;destination:string;upload:{method:string;url:string;headers:Record<string,string>}};
type FileInfo={id:string;name:string;url:string};
const pageSize=20;
const ordered=(items:Entry[])=>[...items].sort((a,b)=>a.sortOrder-b.sortOrder||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
type ContentProps={spaceId:string;modelKey:string;recordId:string;writable:boolean;defaultExpanded?:boolean;title?:string};
const imageTypes=new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif']);
type Draft={type:Entry['type'];title:string;text:string;file:File|null;entry?:Entry};
const blank=():Draft=>({type:'text',title:'',text:'',file:null});
const field='h-10 min-w-0 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
const label='block min-w-0 space-y-1.5 text-sm font-medium text-stone-700';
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
  },[near,root,entry.id,entry.version]);
  return <div ref={ref} className="min-h-20 overflow-hidden rounded-xl bg-stone-50">{src?<img src={src} loading="lazy" decoding="async" alt={entry.title??'补充图片'} className="max-h-[65vh] w-auto max-w-full object-contain"/>:<p className="p-4 text-sm text-stone-500">{failed?'图片加载失败，可下载原文件。':'图片加载中…'}</p>}</div>;
}
export function RecordContent(props:ContentProps){return <ContentDocument key={JSON.stringify([props.spaceId,props.modelKey,props.recordId])} {...props}/>;}
function ContentDocument({spaceId,modelKey,recordId,writable,defaultExpanded=false,title='补充内容'}:ContentProps){
  const toast=useToast();
  const [expanded,setExpanded]=useState(defaultExpanded),[started,setStarted]=useState(defaultExpanded),[editing,setEditing]=useState(false);
  const sentinel=useRef<HTMLDivElement>(null);
  const root='/api/lifespace/core/v1/spaces/'+encodeURIComponent(spaceId)+'/models/'+encodeURIComponent(modelKey)+'/records/'+encodeURIComponent(recordId)+'/content';
  const [entries,setEntries]=useState<Entry[]>([]),[cursor,setCursor]=useState<string|null>(null),[draft,setDraft]=useState<Draft|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
  const generation=useRef(0),paging=useRef(false);
  useEffect(()=>{if(!started)return;let live=true;generation.current++;setLoading(true);setError('');
    apiRequest<Page>(root+'?limit='+pageSize).then(p=>{if(live){setEntries(p.items);setCursor(p.nextCursor);}}).catch(e=>{if(live)setError(fail(e));}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;generation.current++;};
  },[root,revision,started]);
  function refresh(){setRevision(x=>x+1);}
  async function more(){if(!cursor||busy||loading||paging.current)return;paging.current=true;const g=generation.current;setLoading(true);setError('');try{const p=await apiRequest<Page>(root+'?limit='+pageSize+'&cursor='+encodeURIComponent(cursor));if(g===generation.current){setEntries(old=>ordered([...old,...p.items.filter(n=>!old.some(o=>o.id===n.id))]));setCursor(p.nextCursor);}}catch(e){if(g===generation.current)setError(fail(e));}finally{paging.current=false;if(g===generation.current)setLoading(false);}}
  useEffect(()=>{const node=sentinel.current;if(!expanded||!cursor||loading||busy||error||!node)return;const observer=new IntersectionObserver(items=>{if(items.some(x=>x.isIntersecting))void more();},{rootMargin:'250px'});observer.observe(node);return()=>observer.disconnect();},[expanded,cursor,loading,busy,error]);
  async function save(e:FormEvent){e.preventDefault();if(!draft||!writable||busy||loading)return;const g=generation.current;setBusy(true);setError('');
    try{
      const title=draft.title.trim()||null;let value:unknown;
      if(draft.type==='file'){
        if(!draft.file&&draft.entry){value=undefined;}
        else{
          const file=draft.file;if(!file||file.size<1||file.size>100*1024*1024)throw new Error('请选择不超过 100 MiB 的文件');
          const mime=file.type||'application/octet-stream';
          const upload=await apiRequest<Upload>(root+'/file-uploads',post({name:file.name,contentType:mime,size:file.size}));
          if(upload.destination!=='native'||upload.upload.method!=='PUT'||!/^upl_[a-f0-9]{32}$/u.test(upload.id)||upload.upload.headers['content-type']!==mime)throw new Error('文件上传协议不匹配');
          if(g!==generation.current)return;
          const put=await fetch(signedR2(upload.upload.url),{method:'PUT',body:file,headers:{'content-type':mime},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
          if(!put.ok)throw new Error('文件传输失败');
          if(g!==generation.current)return;
          const fileInfo=await apiRequest<{id:string}>(root+'/file-uploads/'+upload.id+'/complete',{method:'POST'});
          if(!/^fil_[a-f0-9]{32}$/u.test(fileInfo.id))throw new Error('文件完成响应无效');value={fileId:fileInfo.id};
        }
      }else if(draft.type==='link')value={url:linkUrl(draft.text.trim())};
      else{if(!draft.text.trim())throw new Error('请输入内容');value=draft.text;}
      if(g!==generation.current)return;
      const saved=draft.entry?await apiRequest<Entry>(root+'/'+encodeURIComponent(draft.entry.id),{method:'PATCH',body:JSON.stringify({title,version:draft.entry.version,...(value===undefined?{}:{value})})}):await apiRequest<Entry>(root,post({type:draft.type,title,value}));
      if(g===generation.current){setDraft(null);setEntries(old=>ordered([...old.filter(o=>o.id!==saved.id),saved]));toast('已保存');}
    }catch(e){if(g===generation.current)setError(fail(e));}finally{if(g===generation.current)setBusy(false);}
  }
  async function remove(entry:Entry){if(!writable||busy||loading||!window.confirm('删除这条补充内容？'))return;const g=generation.current;setBusy(true);setError('');try{await apiRequest(root+'/'+encodeURIComponent(entry.id),{method:'DELETE',body:JSON.stringify({version:entry.version})});if(g===generation.current){setEntries(old=>old.filter(o=>o.id!==entry.id));toast('已删除');}}catch(e){if(g===generation.current)setError(fail(e));}finally{if(g===generation.current)setBusy(false);}}
  async function download(entry:Entry){if(busy||loading||entry.type!=='file'||typeof entry.value==='string'||!('fileId' in entry.value))return;const g=generation.current;setBusy(true);setError('');try{
    const result=await apiRequest<FileInfo>(root+'/'+encodeURIComponent(entry.id)+'/file-download',{method:'POST'});
    if(result.id!==entry.value.fileId)throw new Error('文件响应不匹配');
    const res=await fetch(signedR2(result.url),{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
    if(!res.ok)throw new Error('文件下载失败');const blob=await res.blob();if(g!==generation.current)return;
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=entry.value.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){if(g===generation.current)setError(fail(e));}finally{if(g===generation.current)setBusy(false);}}
  function edit(entry:Entry){setError('');setDraft({entry,type:entry.type,title:entry.title??'',text:typeof entry.value==='string'?entry.value:'url' in entry.value?entry.value.url:'',file:null});}
  return <Card className="space-y-3 p-5"><div className="flex items-center justify-between gap-2"><button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left font-semibold" aria-expanded={expanded} onClick={()=>{setExpanded(v=>!v);setStarted(true);}}><FileText className="size-4 text-stone-500"/>{title}{expanded?<ChevronUp className="ml-auto size-4"/>:<ChevronDown className="ml-auto size-4"/>}</button>{expanded&&<RefreshButton label="刷新补充内容" loading={loading} disabled={busy||!!draft} onRefresh={refresh}/>}{expanded&&writable&&<Button variant="ghost" disabled={busy||!!draft} onClick={()=>setEditing(v=>!v)}>{editing?'完成':<><Pencil className="size-4"/>编辑</>}</Button>}</div>
    {expanded&&<><div className="space-y-5 text-sm leading-7">{entries.map(entry=><article key={entry.id} className="min-w-0 space-y-2">
      {entry.title&&<h3 className="break-words font-semibold">{entry.title}</h3>}
      {entry.type==='text'&&typeof entry.value==='string'&&<p className="whitespace-pre-wrap break-words">{entry.value}</p>}
      {entry.type==='link'&&typeof entry.value!=='string'&&'url'in entry.value&&/^https?:\/\//i.test(entry.value.url)&&<a className="flex items-center gap-2 break-all text-emerald-700" href={entry.value.url} target="_blank" rel="noopener noreferrer"><LinkIcon className="size-4 shrink-0"/>{entry.value.url}</a>}
      {entry.type==='file'&&typeof entry.value!=='string'&&'fileId'in entry.value&&<>{imageTypes.has(entry.value.contentType)&&<ContentImage key={entry.id+':'+entry.version} root={root} entry={entry}/>}<button type="button" disabled={busy} onClick={()=>void download(entry)} className="flex w-full items-center gap-3 rounded-xl bg-stone-50 p-3 text-left"><FileText className="size-5 shrink-0 text-stone-500"/><span className="min-w-0 flex-1 break-words">{entry.value.name}</span><Download className="size-4 shrink-0 text-stone-500"/></button></>}
      {editing&&writable&&<div className="flex justify-end gap-1"><Button variant="ghost" disabled={busy||loading||!!draft} onClick={()=>edit(entry)}>编辑</Button><Button variant="ghost" disabled={busy||loading||!!draft} onClick={()=>void remove(entry)}>删除</Button></div>}
    </article>)}</div>
    {error&&!draft&&<div role="alert" className="text-sm text-amber-800">{error} <Button variant="ghost" disabled={busy||loading} onClick={refresh}>重试</Button></div>}
    {loading&&<div className="space-y-2 animate-pulse"><div className="h-3 w-3/4 rounded bg-stone-100"/><div className="h-3 w-1/2 rounded bg-stone-100"/></div>}
    {!loading&&!error&&!entries.length&&<p className="text-sm text-stone-500">暂无补充内容</p>}
    {cursor&&<div ref={sentinel}><Button variant="ghost" disabled={loading||busy} onClick={()=>void more()}>加载更多</Button></div>}
    {editing&&writable&&<><p className="text-xs text-stone-500">此处内容不加密，请勿录入敏感信息。</p><Button disabled={busy||loading||!!draft||!!error} onClick={()=>{setError('');setDraft(blank());}}><Plus className="size-4"/>添加内容</Button></>}
    </>}
    {draft&&<RecordEditorModal title={draft.entry?'编辑补充内容':'添加补充内容'} busy={busy} onClose={()=>{setDraft(null);setError('');}} onSubmit={save} error={error} submitDisabled={loading||!writable}><label className={label}>类型<select className={field} disabled={!!draft.entry||busy} value={draft.type} onChange={e=>setDraft({...draft,type:e.target.value as Entry['type'],text:'',file:null})}><option value="text">文字</option><option value="link">链接</option><option value="file">文件 / 图片</option></select></label><label className={label}>标题<input className={field} maxLength={160} value={draft.title} disabled={busy} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
    {draft.type==='file'?<div className="space-y-2"><p className={label}>文件</p>{draft.entry&&typeof draft.entry.value!=='string'&&'name' in draft.entry.value&&<p className="text-xs text-stone-500">当前文件：{draft.entry.value.name}（不选新文件则保留）</p>}<FileUploadField label="选择补充内容文件" files={draft.file?[draft.file]:[]} disabled={busy} onChange={files=>setDraft({...draft,file:files[0]??null})}/></div>:<label className={label}>{draft.type==='link'?'链接地址':'内容'}<textarea className="min-h-20 w-full rounded-xl border border-stone-200 p-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" maxLength={draft.type==='link'?2048:20000} disabled={busy} value={draft.text} onChange={e=>setDraft({...draft,text:e.target.value})}/></label>}
    </RecordEditorModal>}
  </Card>;
}
