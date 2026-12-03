// Content sortOrder is an integer [0, 1e9]; server breaks ties by createdAt/id.
const MAX=1_000_000_000;
const STEP=1024;
export function nextContentOrder(entries){
  return Math.min(MAX,(entries.at(-1)?.sortOrder??-STEP)+STEP);
}
export function contentReorderPlan(entries,sourceId,targetId,after=false){
  const source=entries.find(e=>e.id===sourceId),target=entries.find(e=>e.id===targetId);
  if(!source||!target||source===target)return [];
  const desired=entries.filter(e=>e!==source);
  desired.splice(desired.indexOf(target)+(after?1:0),0,source);
  if(desired.every((e,i)=>e===entries[i]))return [];
  const i=desired.indexOf(source);
  const lo=i===0?-1:desired[i-1].sortOrder;
  const hi=i===desired.length-1?MAX+1:desired[i+1].sortOrder;
  if(hi-lo>1){
    const order=i===desired.length-1?Math.min(MAX,lo+STEP):i===0?Math.max(0,hi-STEP):Math.floor((lo+hi)/2);
    return [{id:source.id,version:source.version,sortOrder:order}];
  }
  // Legacy ties / exhausted gaps: find the smallest expandable range that
  // admits strict ranks. Never rewrite other rows outside that range.
  let left=i,right=i;
  while(true){
    const lower=left===0?-1:desired[left-1].sortOrder;
    const upper=right===desired.length-1?MAX+1:desired[right+1].sortOrder;
    const count=right-left+1;
    if(upper-lower-1>=count){
      const step=Math.min(STEP,Math.floor((upper-lower)/(count+1)));
      if(step>=1)return desired.slice(left,right+1).map((e,j)=>({id:e.id,version:e.version,sortOrder:lower+step*(j+1)})).filter((x,j)=>x.sortOrder!==desired[left+j].sortOrder);
    }
    if(left===0&&right===desired.length-1)throw new Error('内容排序空间不足');
    if(right<desired.length-1)right++;
    if(left>0)left--;
  }
}

/** Local preview only: preserve acknowledged versions until the server replies. */
export function projectContentOrder(entries,plan){
  const ranks=new Map(plan.map(step=>[step.id,step.sortOrder]));
  return entries.map(entry=>ranks.has(entry.id)?{...entry,sortOrder:ranks.get(entry.id)}:entry);
}

/** Compute a net rank patch from the latest confirmed order to the final view.
 * Retain a longest increasing subsequence of existing positions as anchors,
 * then move remaining rows using the existing bounded rank allocator.
 */
export function contentOrderDiff(confirmed,desired){
  const positions=new Map(confirmed.map((e,i)=>[e.id,i]));
  const ids=desired.map(e=>e.id);
  if(ids.length!==confirmed.length||new Set(ids).size!==ids.length||ids.some(id=>!positions.has(id)))throw new Error('内容列表已变化，请刷新');
  if(ids.every((id,i)=>id===confirmed[i].id))return [];
  const tails=[],previous=new Array(ids.length).fill(-1);
  for(let i=0;i<ids.length;i++){
    const pos=positions.get(ids[i]);
    let lo=0,hi=tails.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(positions.get(ids[tails[mid]])<pos)lo=mid+1;else hi=mid;}
    if(lo>0)previous[i]=tails[lo-1];
    tails[lo]=i;
  }
  const anchors=new Set();
  for(let i=tails.at(-1);i!==undefined&&i>=0;i=previous[i])anchors.add(ids[i]);
  let rows=[...confirmed];
  for(let i=ids.length-1;i>=0;i--){
    const id=ids[i];
    if(anchors.has(id))continue;
    const target=ids[i+1]??rows.at(-1).id;
    const after=i===ids.length-1;
    const plan=contentReorderPlan(rows,id,target,after);
    if(!plan.length)continue;
    rows=projectContentOrder(rows,plan);
    const [moved]=rows.splice(rows.findIndex(e=>e.id===id),1);
    rows.splice(rows.findIndex(e=>e.id===target)+(after?1:0),0,moved);
  }
  if(!rows.every((e,i)=>e.id===ids[i]))throw new Error('内容排序计划不一致');
  const original=new Map(confirmed.map(e=>[e.id,e]));
  return rows.filter(e=>e.sortOrder!==original.get(e.id).sortOrder).map(e=>({id:e.id,version:original.get(e.id).version,sortOrder:e.sortOrder}));
}

/** Trailing debounce; one task in flight, only the latest pending task survives.
 * A new drop resets the deadline even during a write. No timers survive cancel.
 */
export function createContentOrderDebouncer({delay=500,now=()=>Date.now(),setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id)}={}){
  let timer=null,pending=null,running=false,deadline=0;
  function clear(){if(timer!==null){clearTimer(timer);timer=null;}}
  function arm(){
    clear();
    if(running||!pending)return;
    timer=setTimer(async()=>{
      timer=null;
      const task=pending;
      pending=null;
      if(!task)return;
      running=true;
      try{await task();}finally{running=false;arm();}
    },Math.max(0,deadline-now()));
  }
  return {
    schedule(task){pending=task;deadline=now()+delay;arm();},
    cancel(){pending=null;clear();}
  };
}
