import test from 'node:test';
import assert from 'node:assert/strict';
import { contentReorderPlan, nextContentOrder } from './src/lib/content-order.mjs';
const entries=orders=>orders.map((sortOrder,i)=>({id:String(i),sortOrder,version:i+1,createdAt:String(i).padStart(6,'0')}));
const sort=rows=>[...rows].sort((a,b)=>a.sortOrder-b.sortOrder||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
function verify(rows,source,target,after){
  const plan=contentReorderPlan(rows,source,target,after);
  const desired=rows.filter(e=>e.id!==source);
  const at=desired.findIndex(e=>e.id===target);
  desired.splice(at+(after?1:0),0,rows.find(e=>e.id===source));
  const next=rows.map(e=>{
    const step=plan.find(p=>p.id===e.id);
    if(!step)return e;
    assert.equal(step.version,e.version);
    assert.ok(Number.isInteger(step.sortOrder)&&step.sortOrder>=0&&step.sortOrder<=1_000_000_000);
    return {...e,sortOrder:step.sortOrder};
  });
  assert.equal(new Set(plan.map(p=>p.id)).size,plan.length);
  assert.deepEqual(sort(next).map(e=>e.id),desired.map(e=>e.id));
  return plan;
}
test('one write when rank gap exists; no write for unchanged order',()=>{
  const rows=entries([0,1024,2048,3072]);
  assert.equal(verify(rows,'3','1',false).length,1);
  assert.equal(verify(rows,'1','0',true).length,0);
});
test('legacy ties, boundary ranks and dense ranks preserve order for every move',()=>{
  for(const orders of [[0,0,0,0,0],[1,1,2,2,2],[0,1,2,3,4],[0,0,1024,1024],[999999996,999999997,999999998,999999999,1000000000],[1000000000,1000000000,1000000000],[0,1000000000,1000000000]]){
    const rows=entries(orders);
    for(const source of rows)for(const target of rows)if(source!==target)for(const after of [false,true])verify(rows,source.id,target.id,after);
  }
});
test('append respects server rank bounds',()=>{
  assert.equal(nextContentOrder([]),0);
  assert.equal(nextContentOrder(entries([0,1024])),2048);
  assert.equal(nextContentOrder(entries([1000000000])),1000000000);
});
