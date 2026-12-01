import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn';

export function RecordMark({children,large=false}:{children:ReactNode;large?:boolean}){
  return <span className={cn('grid shrink-0 place-items-center bg-emerald-50 text-emerald-700',large?'size-14 rounded-2xl':'size-11 rounded-xl')}>{children}</span>;
}
export function RecordRow({icon,title,meta,trailing,actions,to,onOpen}:{icon:ReactNode;title:ReactNode;meta?:ReactNode;trailing?:ReactNode;actions?:ReactNode;to?:string;onOpen?:()=>void}){
  const content=<><RecordMark>{icon}</RecordMark><span className="min-w-0 flex-1 space-y-1"><span className="block break-words font-medium text-stone-900">{title}</span>{meta!=null&&<span className="block break-words text-xs text-stone-500">{meta}</span>}</span>{trailing&&<span className="shrink-0">{trailing}</span>}{(to||onOpen)&&<ChevronRight aria-hidden="true" className="size-4 shrink-0 text-stone-400"/>}</>;
  const cls='flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left';
  return <div className="flex min-w-0 items-center">{to?<Link to={to} onClick={onOpen} className={cls+' hover:bg-stone-50'}>{content}</Link>:onOpen?<button type="button" onClick={onOpen} className={cls+' hover:bg-stone-50'}>{content}</button>:<div className={cls}>{content}</div>}{actions&&<div className="mr-3 flex shrink-0 items-center gap-1">{actions}</div>}</div>;
}
export function RecordHeading({icon,title,meta,actions}:{icon?:ReactNode;title:ReactNode;meta?:ReactNode;actions?:ReactNode}){
  return <div className="flex flex-wrap items-center gap-3">{icon!=null&&<RecordMark large>{icon}</RecordMark>}<div className="min-w-0 flex-1"><h2 className="break-words text-xl font-semibold text-stone-900">{title}</h2>{meta!=null&&<div className="mt-1 break-words text-sm text-stone-500">{meta}</div>}</div>{actions&&<div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}</div>;
}
export function PropertyRow({label,children}:{label:ReactNode;children:ReactNode}){
  return <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-4 text-sm"><span className="break-words text-stone-500">{label}</span><span className="min-w-0 whitespace-pre-wrap break-words text-right text-stone-900">{children??'未设置'}</span></div>;
}
