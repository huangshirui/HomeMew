import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryQueries, reminderQuery, expiryInfo, addCalendarDays, loadPartitionPage } from './src/lib/inventory-list-query.mjs';
const base={search:'',typeRef:'',status:'active',expiry:'all',order:'priority',today:'2026-12-01'};
test('date-only risk boundaries are stable and calendar based',()=>{
  assert.equal(addCalendarDays('2026-12-01',30),'2026-12-31');
  assert.equal(addCalendarDays('2028-02-28',1),'2028-02-29');
  assert.deepEqual(expiryInfo('2026-11-28',base.today),{label:'已过期 3 天',tone:'danger'});
  assert.equal(expiryInfo(base.today,base.today).label,'今天到期');
  assert.equal(expiryInfo('2026-12-08',base.today).tone,'urgent');
  assert.equal(expiryInfo('2026-12-09',base.today).tone,'soon');
  assert.equal(expiryInfo('2026-12-31',base.today).tone,'soon');
  assert.equal(expiryInfo('2027-01-01',base.today).tone,'normal');
  assert.equal(expiryInfo(null,base.today).label,'');
});
test('canonical query sorts and filters the entire set before pagination',()=>{
  const [risk,other]=inventoryQueries({...base,search:'passport',typeRef:'rec_1'});
  assert.deepEqual(risk.filter.and,[{field:'typeRef',op:'contains',value:'rec_1'},{field:'status',op:'eq',value:'active'},{field:'expiresOn',op:'lte',value:'2026-12-31'}]);
  assert.deepEqual(other.filter.and[2],{or:[{field:'expiresOn',op:'gt',value:'2026-12-31'},{field:'expiresOn',op:'isNull'}]});
  assert.deepEqual(risk.search,{text:'passport'});
  assert.deepEqual(other.sort,[{field:'name',direction:'asc'}]);
  for(const [order,direction] of [['expiry-asc','asc'],['expiry-desc','desc']]){
    const q=inventoryQueries({...base,order});assert.equal(q.length,1);assert.deepEqual(q[0].sort,[{field:'expiresOn',direction},{field:'name',direction:'asc'}]);
  }
  assert.equal(inventoryQueries({...base,expiry:'soon'}).length,1);
  assert.deepEqual(reminderQuery('expired',base.today).page,{limit:1,cursor:null});
  assert.deepEqual(reminderQuery('soon',base.today).filter.and[0],{field:'status',op:'eq',value:'active'});
});
test('paged risk partitions preserve order, cap each response and continue without eager scan',async()=>{
  const queries=inventoryQueries(base);
  const risk=Array.from({length:23},(_,i)=>({id:'risk-'+i}));
  const other=Array.from({length:41},(_,i)=>({id:'other-'+i}));
  const calls=[];
  async function fetchPage(q){
    const data=q.sort[0].field==='expiresOn'?risk:other;
    const offset=Number(q.page.cursor??0),end=Math.min(data.length,offset+q.page.limit);
    calls.push(q.page);
    return {items:data.slice(offset,end),nextCursor:end<data.length?String(end):null};
  }
  const first=await loadPartitionPage(queries,null,fetchPage);
  assert.equal(first.items.length,20);assert.equal(calls.length,1);assert.deepEqual(first.nextCursor,{index:0,cursor:'20'});
  const second=await loadPartitionPage(queries,first.nextCursor,fetchPage);
  assert.equal(second.items.length,20);assert.deepEqual(second.items,[...risk.slice(20),...other.slice(0,17)]);
  assert.deepEqual(calls.slice(1),[{limit:20,cursor:'20'},{limit:17,cursor:null}]);
  const third=await loadPartitionPage(queries,second.nextCursor,fetchPage);
  const fourth=await loadPartitionPage(queries,third.nextCursor,fetchPage);
  assert.equal(fourth.nextCursor,null);assert.deepEqual([...first.items,...second.items,...third.items,...fourth.items],[...risk,...other]);
});
test('empty risk partition falls through without materializing unrelated rows',async()=>{
  let calls=0;const page=await loadPartitionPage(inventoryQueries(base),null,async()=>({items:++calls===1?[]:[{id:'one'}],nextCursor:null}));
  assert.equal(calls,2);assert.deepEqual(page,{items:[{id:'one'}],nextCursor:null});
});
