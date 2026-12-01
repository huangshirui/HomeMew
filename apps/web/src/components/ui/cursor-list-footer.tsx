import { useEffect, useRef } from 'react';
import { Button } from './button';
import { LoaderCircle } from 'lucide-react';

/** Progressive loading with accessible explicit fallback and non-destructive retry. */
export function CursorListFooter({hasMore,loading,error,enabled=true,loaded,onMore,endLabel='已显示全部记录'}:{hasMore:boolean;loading:boolean;error:string;enabled?:boolean;loaded:boolean;onMore:()=>void;endLabel?:string}){
  const anchor=useRef<HTMLDivElement>(null);
  const latest=useRef(onMore);latest.current=onMore;
  useEffect(()=>{const node=anchor.current;if(!node||!enabled||!hasMore||loading||error||typeof IntersectionObserver==='undefined')return;
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();latest.current();}},{rootMargin:'250px'});observer.observe(node);return()=>observer.disconnect();
  },[enabled,hasMore,loading,error,loaded]);
  if(!loaded)return null;
  return <div ref={anchor} className="flex min-h-10 items-center justify-center gap-2 text-xs text-stone-500">
    {loading?<><LoaderCircle className="size-4 animate-spin"/>正在加载更多…</>:error?<><span role="alert">{error}</span><Button variant="ghost" disabled={!enabled} onClick={onMore}>重试</Button></>:hasMore?<Button variant="ghost" onClick={onMore} disabled={!enabled}>加载更多</Button>:endLabel}
  </div>;
}
