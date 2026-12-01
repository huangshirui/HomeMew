import { useEffect, useState, type FormEvent } from 'react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { RecordEditorModal } from './ui/record-editor-modal';
import { apiRequest } from '../lib/api-client';
import { useSpaceCrypto } from '../lib/space-crypto';

type EncryptedProfileModel='credential_profile'|'online_account_profile';
type Encryption={format:string;keyVersion:number;transferSize:number;transferContentType:string};
type Upload={id:string;fileId:string;destination:string;encryption:Encryption;upload:{method:string;url:string;headers:Record<string,string>}};
type Download={id:string;name:string;size:number;contentType:string;url:string;encryption:Encryption};
const fileIdPattern=/^fil_[a-f0-9]{32}$/u;
const inputClass='h-10 min-w-0 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
const labelClass='block min-w-0 space-y-1.5 text-sm font-medium text-stone-700';
function r2Url(value:string){
  const url=new URL(value);
  if(url.protocol!=='https:'||url.port||url.username||url.password||url.hash||!(/^[0-9a-f]{32}\.r2\.cloudflarestorage\.com$/u.test(url.hostname)))throw new Error('无效的签名文件地址');
  return url.href;
}
function assertEncryption(value:Encryption,size:number){
  if(!value||value.format!=='lsf1'||value.keyVersion!==1||value.transferSize!==size+36||value.transferContentType!=='application/octet-stream')throw new Error('加密文件协议不匹配');
}
const post=(value:unknown):RequestInit=>({method:'POST',body:JSON.stringify(value)});
export function EncryptedProfileFields({spaceId,modelKey,recordId,version,ciphertext,documentIds,writable,onChanged}:{spaceId:string;modelKey:EncryptedProfileModel;recordId:string;version:number;ciphertext:unknown;documentIds:unknown;writable:boolean;onChanged:()=>void}){
  const crypto=useSpaceCrypto(spaceId,modelKey);
  const [password,setPassword]=useState(''),[text,setText]=useState(''),[revealed,setRevealed]=useState(false),[editing,setEditing]=useState(false),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [unlockOpen,setUnlockOpen]=useState(false),[uploadOpen,setUploadOpen]=useState(false);
  const fieldKey=modelKey==='credential_profile'?'credentialNumber':'password';
  const fieldLabel=modelKey==='credential_profile'?'证照编号':'账号密码';
  const docIds=Array.isArray(documentIds)?documentIds.filter((id):id is string=>typeof id==='string'&&fileIdPattern.test(id)):[];
  const root='/api/lifespace/core/v1/spaces/'+encodeURIComponent(spaceId)+'/models/'+modelKey;
  const recordPath=root+'/records/'+encodeURIComponent(recordId);
  const context={spaceId,modelKey,recordId,fieldKey};
  const active=(g:number)=>g===crypto.generation.current;
  function clearPlain(){setPassword('');setText('');setRevealed(false);setEditing(false);setFile(null);setBusy(false);setUnlockOpen(false);setUploadOpen(false);}
  function lock(){crypto.lock();clearPlain();setError('');}
  // unlock() itself advances the generation; keep its dialog open for retry.
  // A real lock (including visibility/idle) closes all sensitive editors.
  useEffect(()=>{setPassword('');setText('');setRevealed(false);setEditing(false);setFile(null);setBusy(false);setUploadOpen(false);if(!crypto.unlocking)setUnlockOpen(false);},[crypto.lockEpoch]);
  async function unlock(e:FormEvent){e.preventDefault();if(crypto.unlocking||!password)return;const p=password;setPassword('');setError('');
    try{await crypto.unlock(p);setUnlockOpen(false);}
    catch{setError('无法解锁。请检查空间是否已在 LifeSpace 账户中心启用加密、密码及当前权限。');}
  }
  async function reveal(){if(!crypto.unlocked||busy||typeof ciphertext!=='string')return;const g=crypto.generation.current;setBusy(true);setError('');
    try{const plain=await crypto.current().decryptText(context,ciphertext);if(active(g)){setText(plain);setRevealed(true);}}
    catch{if(active(g))setError('解密失败，请重新解锁并确认记录完整性。');}finally{if(active(g))setBusy(false);}
  }
  async function patchEncrypted(data:Record<string,unknown>,g:number){
    if(!active(g)||!writable)throw new Error('操作已取消');
    crypto.current(); // idle lock and generation checked before every write
    if(!active(g))throw new Error('操作已取消');
    await apiRequest(recordPath,{method:'PATCH',body:JSON.stringify({...data,version})});
    if(active(g)){clearPlain();onChanged();}
  }
  async function saveText(e:FormEvent){e.preventDefault();if(!writable||busy||!crypto.unlocked||!editing||!text)return;const g=crypto.generation.current;setBusy(true);setError('');
    try{const wire=await crypto.current().encryptText(context,text);await patchEncrypted({[fieldKey]:wire},g);}
    catch{if(active(g))setError('加密保存失败，未自动重试。请刷新后确认记录版本及权限。');}
    finally{if(active(g))setBusy(false);}
  }
  async function clearText(){if(!writable||busy||!crypto.unlocked||!window.confirm('清除这个加密字段？'))return;const g=crypto.generation.current;setBusy(true);setError('');
    try{await patchEncrypted({[fieldKey]:null},g);}catch{if(active(g))setError('清除失败，请刷新后重试。');}finally{if(active(g))setBusy(false);}
  }
  async function addFile(e:FormEvent){e.preventDefault();if(!file||!writable||busy||!crypto.unlocked||modelKey!=='credential_profile')return;const g=crypto.generation.current;setBusy(true);setError('');
    try{
      if(file.size<1||file.size>100*1024*1024||docIds.length>=100)throw new Error('文件超过上限');
      const local=crypto.current();
      const upload=await apiRequest<Upload>(root+'/file-uploads',post({fieldKey:'documents',recordId,name:file.name,contentType:file.type||'application/octet-stream',size:file.size,encryption:'lsf1'}));
      if(upload.destination!=='native'||!fileIdPattern.test(upload.fileId)||!/^upl_[a-f0-9]{32}$/u.test(upload.id)||upload.upload.method!=='PUT'||upload.upload.headers['content-type']!=='application/octet-stream')throw new Error('加密上传响应无效');
      assertEncryption(upload.encryption,file.size);if(!active(g))return;
      const bytes=new Uint8Array(await file.arrayBuffer());let cipher:Uint8Array;
      try{if(!active(g))return;cipher=await local.encryptFile({spaceId,fileId:upload.fileId},bytes);}
      finally{bytes.fill(0);}
      if(!active(g))return;
      const response=await fetch(r2Url(upload.upload.url),{method:'PUT',headers:{'content-type':'application/octet-stream'},body:new Blob([new Uint8Array(cipher)]),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
      if(!response.ok)throw new Error('密文上传失败');if(!active(g))return;
      const ready=await apiRequest<{id:string;encryption:Encryption}>(root+'/file-uploads/'+upload.id+'/complete',{method:'POST'});
      if(ready.id!==upload.fileId)throw new Error('文件身份不匹配');assertEncryption(ready.encryption,file.size);
      if(!active(g))return;
      await patchEncrypted({documents:[...docIds,ready.id]},g);
    }catch{if(active(g))setError('加密文件上传或关联未完成。请刷新后确认，未自动重复提交。');}
    finally{if(active(g)){setBusy(false);setFile(null);}}
  }
  async function downloadFile(id:string){
    if(!crypto.unlocked||busy||!docIds.includes(id))return;const g=crypto.generation.current;setBusy(true);setError('');
    try{
      const local=crypto.current();
      const info=await apiRequest<Download>(recordPath+'/file-downloads',post({fieldKey:'documents',fileId:id}));
      if(info.id!==id||!Number.isInteger(info.size)||info.size<1||info.size>100*1024*1024)throw new Error('文件响应无效');
      assertEncryption(info.encryption,info.size);if(!active(g))return;
      const response=await fetch(r2Url(info.url),{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
      if(!response.ok)throw new Error('文件下载失败');
      const bytes=new Uint8Array(await response.arrayBuffer());if(!active(g))return;
      const plain=await local.decryptFile({spaceId,fileId:id},bytes,info.size);
      try{
        if(!active(g))return;
        crypto.current();
        // Download as attachment, never render arbitrary decrypted MIME in the app.
        const url=URL.createObjectURL(new Blob([new Uint8Array(plain)],{type:'application/octet-stream'}));
        const a=document.createElement('a');a.href=url;a.download=info.name||'encrypted-document';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }finally{plain.fill(0);}
    }catch{if(active(g))setError('下载或解密失败，请重新解锁并检查文件完整性。');}finally{if(active(g))setBusy(false);}
  }
  async function detachFile(id:string){
    if(!crypto.unlocked||!writable||busy||!window.confirm('从档案移除此文件关联？不会直接删除底层文件。'))return;const g=crypto.generation.current;setBusy(true);setError('');
    try{await patchEncrypted({documents:docIds.filter(v=>v!==id)},g);}catch{if(active(g))setError('移除关联失败，请刷新后重试。');}finally{if(active(g))setBusy(false);}
  }
  return <Card className="space-y-3 p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">加密档案</h2>{crypto.unlocked||crypto.unlocking?<Button onClick={lock}>锁定</Button>:null}</div>
    <p className="text-xs text-stone-500">使用家庭 Space 密码在本机解密。闲置 5 分钟、页面隐藏或离开本页时锁定。密码及明文不会提交服务器。</p>
    {error&&!editing&&!unlockOpen&&!uploadOpen&&<p role="alert" className="text-sm text-amber-800">{error}</p>}
    {!crypto.unlocked?<><Button variant="secondary" disabled={crypto.unlocking} onClick={()=>{setError('');setPassword('');setUnlockOpen(true);}}>解锁档案</Button>
      {unlockOpen&&<RecordEditorModal title="解锁加密档案" busy={crypto.unlocking} onClose={()=>{setPassword('');setError('');setUnlockOpen(false);}} onSubmit={unlock} error={error} submitLabel="解锁" submitDisabled={!password}><label className={labelClass}>空间密码<input className={inputClass} type="password" autoComplete="off" value={password} onChange={e=>setPassword(e.target.value)}/></label></RecordEditorModal>}</>:<>
      <div className="space-y-2 border-t border-stone-100 pt-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm">{fieldLabel}：{typeof ciphertext==='string'?'已加密':'未设置'}</p><div className="flex flex-wrap gap-2">{typeof ciphertext==='string'&&!editing&&<Button disabled={busy} onClick={()=>{if(revealed){setText('');setRevealed(false);}else void reveal();}}>{revealed?'隐藏':'查看'}</Button>}{writable&&!editing&&<Button disabled={busy} onClick={()=>{setText('');setRevealed(false);setError('');setEditing(true);}}>设置</Button>}{writable&&typeof ciphertext==='string'&&!editing&&<Button disabled={busy} onClick={()=>void clearText()}>清除</Button>}</div></div>
      {revealed&&!editing&&<p className="whitespace-pre-wrap break-all text-sm">{text}</p>}
      {editing&&<RecordEditorModal title={'设置'+fieldLabel} busy={busy} onClose={()=>{setText('');setError('');setEditing(false);}} onSubmit={saveText} error={error} submitLabel="加密保存" submitDisabled={!text||!writable}><label className={labelClass}>{fieldLabel}<input className={inputClass} type={fieldKey==='password'?'password':'text'} autoComplete="off" value={text} onChange={e=>setText(e.target.value)}/></label></RecordEditorModal>}</div>
      {modelKey==='credential_profile'&&<div className="space-y-3 border-t border-stone-100 pt-3"><p className="font-medium text-sm">加密证照扫描件 · {docIds.length} 份</p>{docIds.map((id,index)=><div key={id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>扫描件 {index+1}</span><div className="flex gap-2"><Button disabled={busy||editing} onClick={()=>void downloadFile(id)}>解密下载</Button>{writable&&<Button disabled={busy||editing} onClick={()=>void detachFile(id)}>移除</Button>}</div></div>)}
      {writable&&<Button disabled={busy||editing||docIds.length>=100} onClick={()=>{setError('');setFile(null);setUploadOpen(true);}}>添加扫描件</Button>}
      {uploadOpen&&<RecordEditorModal title="添加加密扫描件" busy={busy} onClose={()=>{setFile(null);setError('');setUploadOpen(false);}} onSubmit={addFile} error={error} submitLabel="加密上传" submitDisabled={!file||!writable||docIds.length>=100}><label className={labelClass}>扫描件<input className={inputClass+' py-2'} type="file" onChange={e=>setFile(e.target.files?.[0]??null)}/></label><p className="text-xs text-stone-500">文件将在本机加密后上传。</p></RecordEditorModal>}</div>}
    </>}
  </Card>;
}
