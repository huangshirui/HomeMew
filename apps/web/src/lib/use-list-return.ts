import { useLayoutEffect, useRef } from 'react';

/** Keep scroll preference in the mounted family-scoped route, never persist records.
 * Capture only while the list is visible; restore after its rows are ready.
 */
export function useListReturn(detailId:string|undefined,ready:boolean,scope:string){
  const scroll=useRef(0),previous=useRef(detailId),pending=useRef(false),previousScope=useRef(scope);
  useLayoutEffect(()=>{
    if(previousScope.current!==scope){previousScope.current=scope;scroll.current=0;pending.current=false;previous.current=detailId;return;}
    if(previous.current!==detailId){
      previous.current=detailId;
      pending.current=!detailId;
      if(detailId)window.scrollTo({top:0,behavior:'instant'});
    }
    if(!detailId&&pending.current&&ready){pending.current=false;window.scrollTo({top:scroll.current,behavior:'instant'});}
  },[detailId,ready,scope]);
  useLayoutEffect(()=>{
    if(detailId)return;
    const capture=()=>{if(!pending.current)scroll.current=window.scrollY;};
    window.addEventListener('scroll',capture,{passive:true});
    return()=>window.removeEventListener('scroll',capture);
  },[detailId,scope]);
  return ()=>{if(!detailId&&!pending.current)scroll.current=window.scrollY;};
}
