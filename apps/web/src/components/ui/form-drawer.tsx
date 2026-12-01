import { useEffect, useId, useRef, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useModalScrollLock } from '../../lib/modal-scroll';
import { showScrollbarWhileScrolling } from './modal-behavior';
import { Button } from './button';

type Props={title:ReactNode;busy?:boolean;onClose:()=>void;onSubmit:(event:FormEvent<HTMLFormElement>)=>void;children:ReactNode;footer:ReactNode;subtitle?:ReactNode;layer?:number};
/** All popup editors: desktop right drawer, compact viewport bottom sheet.
 * Keep form controls in one native form; only the body scrolls.
 * No backdrop dismissal: long drafts must not be lost by accidental clicks.
 */
export function FormDrawer({title,busy=false,onClose,onSubmit,children,footer,subtitle,layer=50}:Props){
  const titleId=useId(),panel=useRef<HTMLFormElement>(null);
  const latest=useRef({busy,onClose});latest.current={busy,onClose};
  useModalScrollLock();
  useEffect(()=>{
    const before=document.activeElement instanceof HTMLElement?document.activeElement:null;
    const node=panel.current;if(!node)return;
    if(!node.contains(document.activeElement))node.focus({preventScroll:true});
    const top=()=>{
      // Respect higher nested overlays, including record icon picker.
      const dialogs=Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]')).filter(el=>el.getClientRects().length);
      const z=(el:HTMLElement)=>{let n:HTMLElement|null=el;while(n){const value=Number.parseInt(getComputedStyle(n).zIndex,10);if(Number.isFinite(value))return value;n=n.parentElement;}return 0;};
      return dialogs.sort((a,b)=>z(a)-z(b)).at(-1)===node;
    };
    const key=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||!top())return;
      if(event.key==='Escape'){event.preventDefault();if(!latest.current.busy)latest.current.onClose();}
      if(event.key!=='Tab')return;
      const focusable=Array.from(node.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')).filter(el=>el.getClientRects().length&&el.tabIndex>=0&&!el.matches(':disabled'));
      const first=focusable[0],last=focusable.at(-1);
      if(!first||!last){event.preventDefault();node.focus();return;}
      if(event.shiftKey&&(document.activeElement===first||!focusable.includes(document.activeElement as HTMLElement))){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&(document.activeElement===last||!focusable.includes(document.activeElement as HTMLElement))){event.preventDefault();first.focus();}
    };
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('keydown',key);if(before?.isConnected)before.focus({preventScroll:true});};
  },[]);
  return createPortal(<div className="fixed inset-0 flex items-end justify-center bg-stone-950/40 lg:items-stretch lg:justify-end" style={{zIndex:layer}}>
    <form ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={onSubmit}
      className="form-drawer-panel flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl outline-none lg:h-dvh lg:max-h-dvh lg:max-w-[40rem] lg:rounded-none">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-stone-100 px-5 py-4 sm:px-6">
        <div className="min-w-0"><h2 id={titleId} className="break-words text-lg font-semibold text-stone-950">{title}</h2>{subtitle&&<div className="mt-1 text-xs text-stone-500">{subtitle}</div>}</div>
        <Button variant="ghost" size="icon" aria-label="关闭" disabled={busy} onClick={onClose}><X className="size-5"/></Button>
      </header>
      <div onScroll={showScrollbarWhileScrolling} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain scrollbar-overlay px-5 py-5 sm:px-6">{children}</div>
      <footer className="shrink-0 border-t border-stone-100 bg-white px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">{footer}</footer>
    </form>
  </div>,document.body);
}
