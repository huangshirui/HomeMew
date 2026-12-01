import { RefreshCw } from 'lucide-react';
import { Button } from './button';

/** Tasks reference pattern: content toolbar, far right, no text or border. */
export function RefreshButton({loading=false,disabled=false,onRefresh,label='刷新'}:{loading?:boolean;disabled?:boolean;onRefresh:()=>void;label?:string}){
  return <Button variant="ghost" size="icon" className="ml-auto shrink-0" aria-label={label} title={label} aria-busy={loading} disabled={loading||disabled} onClick={onRefresh}><RefreshCw aria-hidden="true" className={`size-4 ${loading?'animate-spin':''}`}/></Button>;
}
