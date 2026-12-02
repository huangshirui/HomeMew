import { Card } from './card';

/** Mirrors RecordHeading, natural-width Tabs, and the property grid.
 * Unknown profile fields are not represented as a guessed large placeholder.
 */
export function RecordDetailSkeleton({label='详情',properties=3,tabs=3,content=false}:{label?:string;properties?:number;tabs?:number;content?:boolean}){
  return <div role="status" aria-label={'正在加载'+label} aria-busy="true" className="space-y-4 motion-safe:animate-pulse">
    <Card className="p-5"><div className="flex items-center gap-3"><span className="size-14 shrink-0 rounded-2xl bg-stone-100"/><div className="min-w-0 flex-1 space-y-2"><div className="h-6 w-28 max-w-full rounded bg-stone-100"/><div className="h-4 w-24 max-w-full rounded bg-stone-100"/></div><span className="h-10 w-14 rounded-xl bg-stone-100"/><span className="size-10 rounded-xl bg-stone-100"/></div></Card>
    {tabs>0&&<div className="flex min-h-10 items-center gap-3"><div className="flex min-w-0 flex-1 items-center gap-5 border-b border-stone-200 py-3">{Array.from({length:tabs},(_,i)=><span key={i} className="h-4 w-12 rounded bg-stone-100"/>)}</div><span className="size-10 shrink-0 rounded-xl bg-stone-100"/></div>}
    <Card className="space-y-4 p-5"><div className="h-6 w-20 rounded bg-stone-100"/><div className="space-y-3">{Array.from({length:properties},(_,i)=><div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-4"><span className="h-5 w-16 rounded bg-stone-100"/><span className="h-5 w-20 justify-self-end rounded bg-stone-100"/></div>)}</div></Card>
    {content&&<Card className="flex items-center justify-between p-5"><span className="h-5 w-24 rounded bg-stone-100"/><span className="size-4 rounded bg-stone-100"/></Card>}
  </div>;
}
