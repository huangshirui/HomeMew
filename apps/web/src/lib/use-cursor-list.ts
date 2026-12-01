import { useCallback, useEffect, useRef, useState } from 'react';
type Page<T,C>={items:T[];nextCursor:C|null};
type Snapshot<T,C>={key:string;items:T[];cursor:C|null;loaded:boolean;loading:boolean;more:boolean;error:string;moreError:string};
const blank=<T,C>(key:string):Snapshot<T,C>=>({key,items:[],cursor:null,loaded:false,loading:false,more:false,error:'',moreError:''});
/** Bounded cursor loading. Same-key refresh keeps rows until authoritative response.
 * Keep the owning view mounted for back navigation, never persist business rows.
 */
export function useCursorList<T extends {id:string},C>({queryKey,revision,enabled,load,errorMessage,authorityError}:{queryKey:string;revision:number;enabled:boolean;load:(cursor:C|null)=>Promise<Page<T,C>>;errorMessage:(e:unknown)=>string;authorityError:(e:unknown)=>boolean}){
  const [state,setState]=useState<Snapshot<T,C>>(()=>blank(queryKey));
  const ref=useRef(state);const serial=useRef(0);const inFlight=useRef(false);
  const applied=useRef<{key:string;revision:number}|null>(null);
  const latest=useRef({load,errorMessage,authorityError});latest.current={load,errorMessage,authorityError};
  const commit=useCallback((value:Snapshot<T,C>)=>{ref.current=value;setState(value);},[]);
  useEffect(()=>{
    if(!enabled)return;
    if(applied.current?.key===queryKey&&applied.current.revision===revision&&!ref.current.error)return;
    const g=++serial.current;inFlight.current=true;
    const old=ref.current.key===queryKey?ref.current:blank<T,C>(queryKey);
    commit({...old,loading:true,more:false,error:'',moreError:''});
    const api=latest.current;
    void api.load(null).then(p=>{if(g!==serial.current)return;applied.current={key:queryKey,revision};commit({key:queryKey,items:p.items,cursor:p.nextCursor,loaded:true,loading:false,more:false,error:'',moreError:''});},e=>{if(g!==serial.current)return;const denied=api.authorityError(e);if(denied)applied.current=null;const prev=denied?blank<T,C>(queryKey):ref.current;commit({...prev,loaded:true,loading:false,more:false,error:api.errorMessage(e),moreError:''});}).finally(()=>{if(g===serial.current)inFlight.current=false;});
    return()=>{serial.current++;inFlight.current=false;};
  },[queryKey,revision,enabled,commit]);
  const more=useCallback(async()=>{
    const prev=ref.current;if(!enabled||prev.key!==queryKey||prev.cursor===null||prev.loading||prev.error||inFlight.current)return;
    const g=++serial.current;inFlight.current=true;commit({...prev,more:true,moreError:''});const api=latest.current;
    try{const p=await api.load(prev.cursor);if(g!==serial.current)return;const seen=new Set(prev.items.map(r=>r.id));commit({...prev,items:[...prev.items,...p.items.filter(r=>!seen.has(r.id))],cursor:p.nextCursor,more:false,moreError:''});}
    catch(e){if(g!==serial.current)return;if(api.authorityError(e)){applied.current=null;commit({...blank<T,C>(queryKey),loaded:true,error:api.errorMessage(e)});}else commit({...prev,more:false,moreError:api.errorMessage(e)});}
    finally{if(g===serial.current)inFlight.current=false;}
  },[enabled,queryKey,commit]);
  // A hidden view may cancel an in-flight append; reset its transient spinner on return.
  useEffect(()=>{if(enabled&&ref.current.more&&!inFlight.current)commit({...ref.current,more:false});},[enabled,commit]);
  return {...(state.key===queryKey?state:blank<T,C>(queryKey)),loadMore:more};
}
