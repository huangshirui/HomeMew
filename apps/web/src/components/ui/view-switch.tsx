import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type SwitchOption<T extends string>={value:T;label:ReactNode;disabled?:boolean};
type Props<T extends string>={label:string;value:T;options:readonly SwitchOption<T>[];onChange:(value:T)=>void;className?:string};

/** Content navigation: one baseline, no independent filled primary buttons. */
export function Tabs<T extends string>({label,value,options,onChange,className}:Props<T>){
  const buttons=useRef<Array<HTMLButtonElement|null>>([]);
  function keydown(event:KeyboardEvent<HTMLButtonElement>,index:number){
    const available=options.map((o,i)=>o.disabled?-1:i).filter(i=>i>=0);
    const at=available.indexOf(index);
    const next=event.key==='Home'?available[0]:event.key==='End'?available.at(-1):event.key==='ArrowRight'?available[(at+1)%available.length]:event.key==='ArrowLeft'?available[(at-1+available.length)%available.length]:undefined;
    if(next===undefined)return;event.preventDefault();buttons.current[next]?.focus();onChange(options[next].value);
  }
  return <div role="tablist" aria-label={label} className={cn('flex min-w-0 max-w-full gap-2 overflow-x-auto border-b border-stone-200 sm:gap-5',className)}>
    {options.map((o,i)=><button key={o.value} ref={node=>{buttons.current[i]=node;}} type="button" role="tab" aria-selected={value===o.value} tabIndex={value===o.value?0:-1} disabled={o.disabled}
      className={cn('inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-50 sm:px-4',value===o.value?'border-emerald-700 font-semibold text-emerald-800':'border-transparent text-stone-500 hover:text-stone-900')}
      onKeyDown={e=>keydown(e,i)} onClick={()=>onChange(o.value)}>{o.label}</button>)}
  </div>;
}

/** Same-content view or filter switch, not page navigation. */
export function SegmentedControl<T extends string>({label,value,options,onChange,className}:Props<T>){
  return <div role="group" aria-label={label} className={cn('inline-flex max-w-full gap-0.5 overflow-x-auto rounded-xl bg-stone-100 p-1',className)}>
    {options.map(o=><button key={o.value} type="button" aria-pressed={value===o.value} disabled={o.disabled}
      className={cn('inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-50 sm:px-4',value===o.value?'bg-white text-stone-900 shadow-sm':'text-stone-500 hover:text-stone-900')} onClick={()=>onChange(o.value)}>{o.label}</button>)}
  </div>;
}
