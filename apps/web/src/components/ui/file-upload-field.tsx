import { useRef, useState } from 'react';
import { Upload, FileText, X, Lock } from 'lucide-react';
import { Button } from './button';
type Props={files:File[];onChange:(files:File[])=>void;label:string;disabled?:boolean;locked?:boolean;multiple?:boolean;accept?:string;maxBytes?:number;maxFiles?:number;hint?:string};
const size=(n:number)=>n<1024?n+' B':n<1024*1024?(n/1024).toFixed(1)+' KB':(n/1024/1024).toFixed(1)+' MB';
/** Presentation only: selection never uploads. Caller owns validation, encryption and save. */
export function FileUploadField({files,onChange,label,disabled=false,locked=false,multiple=false,accept,maxBytes=100*1024*1024,maxFiles=multiple?100:1,hint}:Props){
  const input=useRef<HTMLInputElement>(null),[error,setError]=useState(''),[dragging,setDragging]=useState(false);
  const blocked=disabled||locked;
  function choose(incoming:File[]){
    if(blocked||!incoming.length)return;
    setError('');
    const match=(file:File)=>!accept||accept.split(',').some(raw=>{const a=raw.trim().toLowerCase();return a.startsWith('.')?file.name.toLowerCase().endsWith(a):a.endsWith('/*')?file.type.startsWith(a.slice(0,-1)):file.type===a;});
    if(incoming.some(f=>!f.size||f.size>maxBytes||!match(f))){setError('文件格式或大小不符合要求（单个最大 '+size(maxBytes)+'）。');return;}
    const next=multiple?[...files,...incoming.filter(f=>!files.some(o=>o.name===f.name&&o.size===f.size&&o.lastModified===f.lastModified))]:incoming.slice(0,1);
    if(next.length>maxFiles){setError('最多可再选择 '+maxFiles+' 个文件。');return;}
    onChange(next);
  }
  return <div className="space-y-2">
    <input ref={input} type="file" aria-label={label} tabIndex={-1} className="hidden" disabled={blocked} multiple={multiple} accept={accept} onChange={e=>{choose(Array.from(e.target.files??[]));e.target.value='';}}/>
    <button type="button" disabled={blocked} aria-label={label} onClick={()=>input.current?.click()}
      onDragOver={e=>{e.preventDefault();if(!blocked)setDragging(true);}} onDragLeave={()=>setDragging(false)}
      onDrop={e=>{e.preventDefault();setDragging(false);choose(Array.from(e.dataTransfer.files));}}
      className={'flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed p-5 text-center text-sm outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 '+(blocked?'border-stone-200 bg-stone-50 text-stone-400':dragging?'border-emerald-500 bg-emerald-50 text-emerald-700':'border-stone-300 bg-stone-50/60 text-stone-600 hover:border-emerald-500 hover:bg-emerald-50/50')}>
      {locked?<Lock className="size-6"/>:<Upload className="size-6"/>}
      <span className="font-medium">{locked?'解锁后可添加文件':'点击选择文件'}</span>
      {!locked&&<span className="hidden text-xs text-stone-500 sm:block">也可拖拽文件到这里</span>}
      <span className="text-xs">{hint??('单个文件最大 '+size(maxBytes))}</span>
    </button>
    {!locked&&files.map((file,index)=><div key={index} className="flex items-center gap-3 rounded-xl border border-stone-100 bg-stone-50 p-3 text-sm"><FileText className="size-5 shrink-0 text-stone-500"/><div className="min-w-0 flex-1"><p className="break-all font-medium">{file.name}</p><p className="text-xs text-stone-500">{size(file.size)} · 待保存</p></div><Button variant="ghost" size="icon" aria-label={'移除 '+file.name} disabled={disabled} onClick={()=>onChange(files.filter((_,i)=>i!==index))}><X className="size-4"/></Button></div>)}
    {error&&!locked&&<p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>;
}
