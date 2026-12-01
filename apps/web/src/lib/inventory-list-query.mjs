// Pure query planning: stable disjoint partitions, no client-side page sorting.
export const INVENTORY_PAGE_SIZE=20;
export function addCalendarDays(day,n){
  const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);
}
export function expiryInfo(date,today){
  if(!date||!today)return {label:'',tone:'normal'};
  const days=(Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
  if(!Number.isFinite(days))return {label:'',tone:'normal'};
  return days<0?{label:'已过期 '+Math.abs(days)+' 天',tone:'danger'}:days===0?{label:'今天到期',tone:'danger'}:days<=7?{label:'剩余 '+days+' 天',tone:'urgent'}:days<=30?{label:'剩余 '+days+' 天',tone:'soon'}:{label:'',tone:'normal'};
}
const predicate=(field,op,value)=>({field,op,value});
const combine=filters=>filters.length?{filter:filters.length===1?filters[0]:{and:filters}}:{};
const sort=(field,direction)=>({field,direction});
export function expiryFilter(mode,today){
  return mode==='expired'?predicate('expiresOn','lt',today):{and:[predicate('expiresOn','gte',today),predicate('expiresOn','lte',addCalendarDays(today,30))]};
}
export function reminderQuery(mode,today){
  return {...combine([predicate('status','eq','active'),expiryFilter(mode,today)]),page:{limit:1,cursor:null}};
}
export function inventoryQueries({search,typeRef,status,expiry,order,today}){
  const base=[];
  if(typeRef)base.push(predicate('typeRef','contains',typeRef));
  if(status)base.push(predicate('status','eq',status));
  if(expiry!=='all')base.push(expiryFilter(expiry,today));
  const build=(extra,sorts)=>({...search?{search:{text:search}}:{},...combine([...base,...extra]),sort:sorts});
  if(order==='name')return [build([],[sort('name','asc')])];
  if(order==='expiry-asc'||order==='expiry-desc')return [build([],[sort('expiresOn',order==='expiry-asc'?'asc':'desc'),sort('name','asc')])];
  if(expiry!=='all')return [build([],[sort('expiresOn','asc'),sort('name','asc')])];
  const cutoff=addCalendarDays(today,30);
  return [build([predicate('expiresOn','lte',cutoff)],[sort('expiresOn','asc'),sort('name','asc')]),
    build([{or:[predicate('expiresOn','gt',cutoff),{field:'expiresOn',op:'isNull'}]}],[sort('name','asc')])];
}
export async function loadPartitionPage(queries,position,fetchPage,limit=INVENTORY_PAGE_SIZE){
  const items=[];let index=position?.index??0,cursor=position?.cursor??null;
  while(index<queries.length&&items.length<limit){
    const page=await fetchPage({...queries[index],page:{limit:limit-items.length,cursor}});
    items.push(...page.items);
    if(page.nextCursor)return {items,nextCursor:{index,cursor:page.nextCursor}};
    index++;cursor=null;
  }
  return {items,nextCursor:index<queries.length?{index,cursor:null}:null};
}
