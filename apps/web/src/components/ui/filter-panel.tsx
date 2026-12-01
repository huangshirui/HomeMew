import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** Expandable content filter surface; callers own submit/debounce and model semantics. */
export function FilterPanel({id,children,className}:{id:string;children:ReactNode;className?:string}){
  return <section id={id} aria-label="搜索与筛选" className={cn('rounded-3xl bg-white p-3 shadow-sm ring-1 ring-stone-200/80 sm:p-4',className??'space-y-3')}>{children}</section>;
}
