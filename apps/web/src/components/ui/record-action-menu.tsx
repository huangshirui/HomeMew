import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';
import { Button } from './button';

export type RecordAction={key:string;label:string;run:()=>void;danger?:boolean;disabled?:boolean};
/** A single accessible overflow affordance. Portal avoids clipped menus in list cards. */
export function RecordActionMenu({label='更多操作',actions,disabled=false}:{label?:string;actions:RecordAction[];disabled?:boolean}){
  const trigger=useRef<HTMLSpanElement>(null),panel=useRef<HTMLDivElement>(null),id=useId();
  const [position,setPosition]=useState<{left:number;top:number;above:boolean}|null>(null);
  const [host,setHost]=useState<HTMLElement|null>(null);
  const close=(restore=false)=>{setPosition(null);if(restore)trigger.current?.querySelector('button')?.focus({preventScroll:true});};
  useEffect(()=>{if(disabled)setPosition(null);},[disabled]);
  useEffect(()=>{
    if(!position)return;
    panel.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true});
    const outside=(e:PointerEvent)=>{if(!trigger.current?.contains(e.target as Node)&&!panel.current?.contains(e.target as Node))setPosition(null);};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setPosition(null);trigger.current?.querySelector('button')?.focus({preventScroll:true});}};
    const layout=(e:Event)=>{if(e.target instanceof Node&&panel.current?.contains(e.target))return;setPosition(null);};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key,true);window.addEventListener('resize',layout);window.addEventListener('scroll',layout,true);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key,true);window.removeEventListener('resize',layout);window.removeEventListener('scroll',layout,true);};
  },[position]);
  if(!actions.length)return null;
  return <span ref={trigger} className="inline-flex shrink-0">
    <Button variant="ghost" size="icon" aria-label={label} title={label} aria-expanded={!!position} aria-controls={position?id:undefined} disabled={disabled} onClick={()=>{
      if(position){close(true);return;}
      const rect=trigger.current?.getBoundingClientRect();if(!rect)return;
      setHost(trigger.current?.closest('dialog')??document.body);
      const above=window.innerHeight-rect.bottom<Math.min(actions.length*44+12,240)&&rect.top>window.innerHeight-rect.bottom;
      setPosition({left:Math.max(8,Math.min(rect.right-176,window.innerWidth-184)),top:above?rect.top-4:rect.bottom+4,above});
    }}><MoreHorizontal className="size-5"/></Button>
    {position&&host&&createPortal(<div id={id} ref={panel} role="group" aria-label={label}
      className="fixed z-[100] w-44 max-h-[min(50dvh,20rem)] overflow-y-auto rounded-xl border border-stone-200 bg-white p-1 shadow-xl"
      style={{left:position.left,top:position.top,transform:position.above?'translateY(-100%)':undefined}}
      onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)&&!trigger.current?.contains(e.relatedTarget))setPosition(null);}}
      onKeyDown={e=>{const buttons=Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]);const i=buttons.indexOf(document.activeElement as HTMLButtonElement);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();buttons[(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}if(e.key==='Tab'){e.preventDefault();close(true);}}}>
      {actions.map(a=><button type="button" key={a.key} disabled={disabled||a.disabled} className={'block min-h-10 w-full rounded-lg px-3 py-2 text-left text-sm disabled:opacity-50 '+(a.danger?'text-red-700 hover:bg-red-50':'text-stone-700 hover:bg-stone-50')} onClick={()=>{close(true);a.run();}}>{a.label}</button>)}
    </div>,host)}
  </span>;
}
