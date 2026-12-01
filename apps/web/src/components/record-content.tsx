import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { RecordEditorModal } from './ui/record-editor-modal';
import { apiRequest } from '../lib/api-client';
import { householdErrorMessage } from '../lib/user-facing-error';

type Entry={id:string;type:'text'|'link'|'file';title:string|null;value:string|{url:string}|{fileId:string;name:string;contentType:string;size:number};version:number;sortOrder:number};
type Page={items:Entry[];nextCursor:string|null};
type Upload={id:string;destination:string;upload:{method:string;url:string;headers:Record<string,string>}};
type FileInfo={id:string;name:string;url:string};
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
export function RecordContent({spaceId,modelKey,recordId,writable}:{spaceId:string;modelKey:string;recordId:string;writable:boolean}){
  const root='/api/lifespace/core/v1/spaces/'+encodeURIComponent(spaceId)+'/models/'+encodeURIComponent(modelKey)+'/records/'+encodeURIComponent(recordId)+'/content';
  const [entries,setEntries]=useState<Entry[]>([]),[cursor,setCursor]=useState<string|null>(null),[draft,setDraft]=useState<Draft|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
  const generation=useRef(0);
  useEffect(()=>{let live=true;generation.current++;setEntries([]);setCursor(null);setDraft(null);setLoading(true);setBusy(false);setError('');
    apiRequest<Page>(root+'?limit=50').then(p=>{if(live){setEntries(p.items);setCursor(p.nextCursor);}}).catch(e=>{if(live)setError(fail(e));}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;generation.current++;};
  },[root,revision]);
  function refresh(){setRevision(x=>x+1);}
  async function more(){if(!cursor||busy||loading)return;const g=generation.current;setLoading(true);setError('');try{const p=await apiRequest<Page>(root+'?limit=50&cursor='+encodeURIComponent(cursor));if(g===generation.current){setEntries(old=>[...old,...p.items.filter(n=>!old.some(o=>o.id===n.id))]);setCursor(p.nextCursor);}}catch(e){if(g===generation.current)setError(fail(e));}finally{if(g===generation.current)setLoading(false);}}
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
      if(draft.entry)await apiRequest(root+'/'+encodeURIComponent(draft.entry.id),{method:'PATCH',body:JSON.stringify({title,version:draft.entry.version,...(value===undefined?{}:{value})})});
      else await apiRequest(root,post({type:draft.type,title,value}));
      if(g===generation.current){setDraft(null);refresh();}
    }catch(e){if(g===generation.current)setError(fail(e));}finally{if(g===generation.current)setBusy(false);}
  }
  async function remove(entry:Entry){if(!writable||busy||loading||!window.confirm('删除这条补充内容？'))return;const g=generation.current;setBusy(true);setError('');try{await apiRequest(root+'/'+encodeURIComponent(entry.id),{method:'DELETE',body:JSON.stringify({version:entry.version})});if(g===generation.current)refresh();}catch(e){if(g===generation.current)setError(fail(e));}finally{if(g===generation.current)setBusy(false);}}
  async function download(entry:Entry){if(busy||loading||entry.type!=='file'||typeof entry.value==='string'||!('fileId' in entry.value))return;const g=generation.current;setBusy(true);setError('');try{
    const result=await apiRequest<FileInfo>(root+'/'+encodeURIComponent(entry.id)+'/file-download',{method:'POST'});
    if(result.id!==entry.value.fileId)throw new Error('文件响应不匹配');
    const res=await fetch(signedR2(result.url),{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
    if(!res.ok)throw new Error('文件下载失败');const blob=await res.blob();if(g!==generation.current)return;
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=entry.value.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){if(g===generation.current)setError(fail(e));}finally{if(g===generation.current)setBusy(false);}}
  function edit(entry:Entry){setError('');setDraft({entry,type:entry.type,title:entry.title??'',text:typeof entry.value==='string'?entry.value:'url' in entry.value?entry.value.url:'',file:null});}
  return <Card className="space-y-3 p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">补充内容</h2><div className="flex gap-2"><Button disabled={busy||loading} onClick={refresh}>刷新</Button>{writable&&<Button disabled={busy||loading||!!draft||!!error} onClick={()=>{setError('');setDraft(blank());}}>添加</Button>}</div></div>
    <p className="text-xs text-stone-500">普通文本、链接及附件不加密。证照扫描件、密码等敏感信息请勿放在这里。</p>
    {error&&!draft&&<p role="alert" className="text-sm text-amber-800">{error}</p>}
    {entries.map(entry=><div key={entry.id} className="space-y-2 border-t border-stone-100 pt-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="min-w-0 break-words font-medium text-sm">{entry.title||(entry.type==='file'&&typeof entry.value!=='string'&&'name'in entry.value?entry.value.name:entry.type==='text'?'文字':'链接')}</p>{writable&&<div className="flex gap-1"><Button disabled={busy||loading||!!draft} onClick={()=>edit(entry)}>编辑</Button><Button disabled={busy||loading||!!draft} onClick={()=>void remove(entry)}>删除</Button></div>}</div>
    {entry.type==='text'&&typeof entry.value==='string'&&<p className="whitespace-pre-wrap break-words text-sm">{entry.value}</p>}
    {entry.type==='link'&&typeof entry.value!=='string'&&'url'in entry.value&&/^https?:\/\//i.test(entry.value.url)&&<a className="break-all text-sm text-emerald-700" href={entry.value.url} target="_blank" rel="noopener noreferrer">{entry.value.url}</a>}
    {entry.type==='file'&&<Button disabled={busy||loading} onClick={()=>void download(entry)}>下载附件</Button>}</div>)}
    {loading&&<p className="text-sm text-stone-500">加载中…</p>}{!loading&&!error&&!entries.length&&<p className="text-sm text-stone-500">暂无补充内容</p>}{cursor&&<Button disabled={loading||busy} onClick={()=>void more()}>加载更多</Button>}
    {draft&&<RecordEditorModal title={draft.entry?'编辑补充内容':'添加补充内容'} busy={busy} onClose={()=>{setDraft(null);setError('');}} onSubmit={save} error={error} submitDisabled={loading||!writable}><label className={label}>类型<select className={field} disabled={!!draft.entry||busy} value={draft.type} onChange={e=>setDraft({...draft,type:e.target.value as Entry['type'],text:'',file:null})}><option value="text">文字</option><option value="link">链接</option><option value="file">文件 / 图片</option></select></label><label className={label}>标题<input className={field} maxLength={160} value={draft.title} disabled={busy} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
    {draft.type==='file'?<label className={label}>文件<input className={field+' py-2'} type="file" disabled={busy} onChange={e=>setDraft({...draft,file:e.target.files?.[0]??null})}/></label>:<label className={label}>{draft.type==='link'?'链接地址':'内容'}<textarea className="min-h-20 w-full rounded-xl border border-stone-200 p-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" maxLength={draft.type==='link'?2048:20000} disabled={busy} value={draft.text} onChange={e=>setDraft({...draft,text:e.target.value})}/></label>}
    </RecordEditorModal>}
  </Card>;
}
