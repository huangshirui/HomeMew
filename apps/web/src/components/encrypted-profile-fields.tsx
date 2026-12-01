import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { EncryptedFieldLabel } from './ui/encrypted-field-label';
import { Button } from './ui/button';
import { Eye, EyeOff, Download } from 'lucide-react';
import { RecordEditorModal } from './ui/record-editor-modal';
import { apiRequest } from '../lib/api-client';
import { useSpaceCrypto } from './space-crypto-provider';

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
type Session=ReturnType<typeof useSpaceCrypto>;
export async function uploadEncryptedDocument(crypto:Session,spaceId:string,modelKey:EncryptedProfileModel,file:File,recordId?:string):Promise<string>{
  if(file.size<1||file.size>100*1024*1024)throw new Error('请选择不超过 100 MiB 的文件');
  const g=crypto.generation.current,local=crypto.current();
  const active=()=>{if(g!==crypto.generation.current)throw new Error('空间已锁定，操作取消');crypto.current();};
  const root='/api/lifespace/core/v1/spaces/'+encodeURIComponent(spaceId)+'/models/'+modelKey;
  const upload=await apiRequest<Upload>(root+'/file-uploads',post({fieldKey:'documents',...(recordId?{recordId}:{}),name:file.name,contentType:file.type||'application/octet-stream',size:file.size,encryption:'lsf1'}));
  if(upload.destination!=='native'||!fileIdPattern.test(upload.fileId)||!/^upl_[a-f0-9]{32}$/u.test(upload.id)||upload.upload.method!=='PUT'||upload.upload.headers['content-type']!=='application/octet-stream')throw new Error('加密上传响应无效');
  assertEncryption(upload.encryption,file.size);active();
  const bytes=new Uint8Array(await file.arrayBuffer());let cipher:Uint8Array;
  try{active();cipher=await local.encryptFile({spaceId,fileId:upload.fileId},bytes);}finally{bytes.fill(0);}
  active();const response=await fetch(r2Url(upload.upload.url),{method:'PUT',headers:{'content-type':'application/octet-stream'},body:new Blob([new Uint8Array(cipher)]),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
  if(!response.ok)throw new Error('密文上传失败');active();
  const ready=await apiRequest<{id:string;encryption:Encryption}>(root+'/file-uploads/'+upload.id+'/complete',{method:'POST'});
  if(ready.id!==upload.fileId)throw new Error('文件身份不匹配');assertEncryption(ready.encryption,file.size);active();return ready.id;
}
export function EncryptedProfileFields({spaceId,modelKey,recordId,ciphertext,documentIds,heading,children}:{spaceId:string;modelKey:EncryptedProfileModel;recordId?:string;ciphertext:unknown;documentIds:unknown;heading:string;children?:ReactNode}){
  const crypto=useSpaceCrypto();
  const [password,setPassword]=useState(''),[text,setText]=useState(''),[revealed,setRevealed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[unlockOpen,setUnlockOpen]=useState(false);
  const fieldKey=modelKey==='credential_profile'?'credentialNumber':'password';
  const fieldLabel=modelKey==='credential_profile'?'证件号':'账号密码';
  const docIds=Array.isArray(documentIds)?documentIds.filter((id):id is string=>typeof id==='string'&&fileIdPattern.test(id)):[];
  const root='/api/lifespace/core/v1/spaces/'+encodeURIComponent(spaceId)+'/models/'+modelKey;
  const recordPath=root+'/records/'+encodeURIComponent(recordId??'');
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const active=(g:number)=>mounted.current&&g===crypto.generation.current;
  useEffect(()=>{setPassword('');setText('');setRevealed(false);setBusy(false);if(!crypto.unlocking)setUnlockOpen(false);},[crypto.lockEpoch]);
  useEffect(()=>{setText('');setRevealed(false);},[recordId,ciphertext]);
  async function unlock(e:FormEvent){e.preventDefault();if(crypto.unlocking||!password)return;const p=password;setPassword('');setError('');
    try{await crypto.unlock(p,modelKey);if(!mounted.current)return;setUnlockOpen(false);await reveal();}catch{if(mounted.current)setError('无法解锁，请检查空间密码及当前权限。');}
  }
  async function reveal(){if(!mounted.current)return;const g=crypto.generation.current;setBusy(true);setError('');
    try{const local=crypto.current();const plain=recordId&&typeof ciphertext==='string'?await local.decryptText({spaceId,modelKey,recordId,fieldKey},ciphertext):'';if(active(g)){setText(plain);setRevealed(true);}}
    catch{if(active(g))setError('解密失败，请检查记录完整性。');}finally{if(active(g))setBusy(false);}
  }
  async function downloadFile(id:string){
    if(!crypto.unlocked||!revealed||busy||!recordId||!docIds.includes(id))return;const g=crypto.generation.current;setBusy(true);setError('');
    try{const local=crypto.current();const info=await apiRequest<Download>(recordPath+'/file-downloads',post({fieldKey:'documents',fileId:id}));
      if(info.id!==id||!Number.isInteger(info.size)||info.size<1||info.size>100*1024*1024)throw new Error('文件响应无效');
      assertEncryption(info.encryption,info.size);if(!active(g))return;
      const response=await fetch(r2Url(info.url),{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});if(!response.ok)throw new Error('文件下载失败');
      const bytes=new Uint8Array(await response.arrayBuffer());if(!active(g))return;
      const plain=await local.decryptFile({spaceId,fileId:id},bytes,info.size);
      try{if(!active(g))return;crypto.current();const url=URL.createObjectURL(new Blob([new Uint8Array(plain)],{type:'application/octet-stream'}));const a=document.createElement('a');a.href=url;a.download=info.name||'encrypted-document';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}finally{plain.fill(0);}
    }catch{if(active(g))setError('下载或解密失败，请检查文件完整性。');}finally{if(active(g))setBusy(false);}
  }
  return <div className="space-y-2">
    <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">{heading}</h2><Button size="icon" variant="ghost" disabled={busy||crypto.unlocking} aria-label={crypto.unlocked&&revealed?'隐藏加密属性':'查看加密属性'} title={crypto.unlocked&&revealed?'隐藏加密属性':'查看加密属性'} onClick={()=>{if(crypto.unlocked&&revealed){setText('');setRevealed(false);return;}if(!crypto.unlocked){setError('');setUnlockOpen(true);}else void reveal();}}>{crypto.unlocked&&revealed?<EyeOff className="size-4"/>:<Eye className="size-4"/>}</Button></div>
    {children}
    <div className="flex items-center gap-2 text-sm"><span className="text-stone-500"><EncryptedFieldLabel>{fieldLabel}</EncryptedFieldLabel></span><span className="ml-auto min-w-0 break-all text-right font-medium">{typeof ciphertext==='string'?(crypto.unlocked&&revealed?text:'••••••••••'):'未设置'}</span></div>
    {modelKey==='credential_profile'&&<div className="space-y-2"><div className="flex items-center gap-2 text-sm"><span className="inline-flex items-center gap-1 text-stone-500">证件扫描件<Lock className="size-3 text-stone-400" aria-label="加密字段"/></span><span className="ml-auto">{docIds.length?docIds.length+' 份附件':'未设置'}</span></div>{crypto.unlocked&&revealed&&docIds.map((id,index)=><Button key={id} variant="secondary" disabled={busy} onClick={()=>void downloadFile(id)}><Download className="size-4"/>扫描件 {index+1}</Button>)}</div>}
    {error&&!unlockOpen&&<p role="alert" className="text-sm text-amber-800">{error}</p>}
    {unlockOpen&&!crypto.unlocked&&<RecordEditorModal title="解锁空间" busy={crypto.unlocking} onClose={()=>{setPassword('');setError('');setUnlockOpen(false);}} onSubmit={unlock} error={error} submitLabel="解锁并查看" submitDisabled={!password}><label className={labelClass}>空间密码<input className={inputClass} type="password" autoComplete="off" value={password} onChange={e=>setPassword(e.target.value)}/></label></RecordEditorModal>}
  </div>;
}
