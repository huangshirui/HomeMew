import { Card } from './card';
import { Button } from './button';

export function ListState({loading,error,retry,label='记录'}:{loading:boolean;error:string;retry:()=>void;label?:string}){
  return <>{error?<div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 p-3 text-sm text-red-700"><span>{error}</span><Button variant="ghost" onClick={retry} disabled={loading}>重试</Button></div>:null}
    {loading?<Card aria-label={'正在加载'+label} aria-busy="true" className="space-y-4 p-5 animate-pulse">{[0,1,2].map(i=><div key={i} className="flex items-center gap-3"><div className="size-10 shrink-0 rounded-xl bg-stone-100"/><div className="flex-1 space-y-2"><div className="h-4 w-1/2 rounded bg-stone-100"/><div className="h-3 w-1/3 rounded bg-stone-100"/></div></div>)}</Card>:null}</>;
}
