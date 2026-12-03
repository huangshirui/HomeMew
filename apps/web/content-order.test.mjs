import test from 'node:test';
import assert from 'node:assert/strict';
import { contentReorderPlan, nextContentOrder, projectContentOrder, contentOrderDiff, createContentOrderDebouncer } from './src/lib/content-order.mjs';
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

test('optimistic drops compose before any acknowledgement; versions remain authoritative',()=>{
  const confirmed=entries([0,0,0,0,0]);
  const intents=[['4','0',false],['2','4',false],['0','3',true]];
  let visible=confirmed;
  for(const [source,target,after] of intents)visible=sort(projectContentOrder(visible,contentReorderPlan(visible,source,target,after)));
  assert.deepEqual(visible.map(e=>e.id),['2','4','1','3','0']);
  assert.deepEqual(confirmed.map(e=>e.sortOrder),[0,0,0,0,0]);
  for(const e of visible)assert.equal(e.version,confirmed.find(c=>c.id===e.id).version);
  let acknowledged=confirmed;
  for(const [source,target,after] of intents){
    const plan=contentReorderPlan(acknowledged,source,target,after);
    for(const step of plan){
      const previous=acknowledged.find(e=>e.id===step.id);
      assert.equal(step.version,previous.version);
      acknowledged=sort(acknowledged.map(e=>e.id===step.id?{...e,sortOrder:step.sortOrder,version:e.version+1}:e));
      // Partial acknowledgement never replaces the already composed view.
      assert.deepEqual(visible.map(e=>e.id),['2','4','1','3','0']);
    }
  }
  assert.deepEqual(acknowledged.map(e=>e.id),visible.map(e=>e.id));
  assert.deepEqual(acknowledged.map(e=>e.sortOrder),visible.map(e=>e.sortOrder));
});

test('net order diff coalesces rapid drops; returning to original order writes nothing',()=>{
  const confirmed=entries([0,1024,2048,3072,4096]);
  let view=confirmed;
  for(const [id,target,after] of [['4','0',false],['4','1',true],['4','3',true]])view=sort(projectContentOrder(view,contentReorderPlan(view,id,target,after)));
  assert.deepEqual(view.map(e=>e.id),confirmed.map(e=>e.id));
  assert.deepEqual(contentOrderDiff(confirmed,view),[]);
  // A single changed row suffices when the target gap has space.
  view=sort(projectContentOrder(view,contentReorderPlan(view,'4','1',false)));
  const plan=contentOrderDiff(confirmed,view);
  assert.equal(plan.length,1);
  assert.deepEqual(sort(projectContentOrder(confirmed,plan)).map(e=>e.id),view.map(e=>e.id));
});
function* permutations(rows){
  if(!rows.length){yield [];return;}
  for(let i=0;i<rows.length;i++)for(const rest of permutations(rows.filter((_,j)=>i!==j)))yield [rows[i],...rest];
}
test('net order diff handles every permutation, tied/dense ranks and current versions',()=>{
  for(const orders of [[0,0,0,0,0],[0,1,2,3,4],[0,0,1024,1024,2048],[0,1024,2048,3072,4096],[999999996,999999997,999999998,999999999,1000000000]]){
    const confirmed=entries(orders);
    for(const desired of permutations(confirmed)){
      const plan=contentOrderDiff(confirmed,desired);
      assert.equal(new Set(plan.map(p=>p.id)).size,plan.length);
      for(const step of plan){
        assert.equal(step.version,confirmed.find(e=>e.id===step.id).version);
        assert.notEqual(step.sortOrder,confirmed.find(e=>e.id===step.id).sortOrder);
        assert.ok(Number.isInteger(step.sortOrder)&&step.sortOrder>=0&&step.sortOrder<=1_000_000_000);
      }
      assert.deepEqual(sort(projectContentOrder(confirmed,plan)).map(e=>e.id),desired.map(e=>e.id));
    }
  }
});
test('replanning after an in-flight acknowledgement drops obsolete rank writes',()=>{
  const confirmed=entries([0,0,0,0,0]);
  const first=sort(projectContentOrder(confirmed,contentReorderPlan(confirmed,'4','0',false)));
  const [sent]=contentOrderDiff(confirmed,first);
  const latest=sort(projectContentOrder(first,contentReorderPlan(first,'4','3',true)));
  const acknowledged=sort(projectContentOrder(confirmed,[sent]).map(e=>e.id===sent.id?{...e,version:e.version+1}:e));
  const next=contentOrderDiff(acknowledged,latest);
  for(const step of next)assert.equal(step.version,acknowledged.find(e=>e.id===step.id).version);
  assert.deepEqual(sort(projectContentOrder(acknowledged,next)).map(e=>e.id),latest.map(e=>e.id));
});
function fakeClock(){
  let now=0,seq=0;
  const timers=new Map();
  return {
    options:{now:()=>now,setTimer:(fn,ms)=>{const id=++seq;timers.set(id,{at:now+ms,fn});return id;},clearTimer:id=>timers.delete(id)},
    advance(ms){
      now+=ms;
      const due=[...timers].filter(([,t])=>t.at<=now).sort((a,b)=>a[1].at-b[1].at);
      return due.map(([id,t])=>{timers.delete(id);return t.fn();});
    },
    get count(){return timers.size;}
  };
}
test('500ms trailing debounce resets on every drop and cancels on unmount',async()=>{
  const clock=fakeClock(),debounce=createContentOrderDebouncer(clock.options),calls=[];
  debounce.schedule(async()=>{calls.push('obsolete');});
  await Promise.all(clock.advance(400));
  debounce.schedule(async()=>{calls.push('latest');});
  await Promise.all(clock.advance(499));
  assert.deepEqual(calls,[]);
  await Promise.all(clock.advance(1));
  assert.deepEqual(calls,['latest']);
  debounce.schedule(async()=>{calls.push('cancelled');});
  debounce.cancel();
  await Promise.all(clock.advance(1000));
  assert.deepEqual(calls,['latest']);
  assert.equal(clock.count,0);
});
test('new drops during a write wait for acknowledgement and latest debounce deadline',async()=>{
  const clock=fakeClock(),debounce=createContentOrderDebouncer(clock.options),calls=[];
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  debounce.schedule(async()=>{calls.push('first');await gate;calls.push('ack');});
  const running=clock.advance(500);
  debounce.schedule(async()=>{calls.push('obsolete');});
  await Promise.all(clock.advance(300));
  debounce.schedule(async()=>{calls.push('latest');});
  assert.equal(clock.count,0);
  await Promise.all(clock.advance(100));
  release();await Promise.all(running);
  await Promise.all(clock.advance(399));
  assert.deepEqual(calls,['first','ack']);
  await Promise.all(clock.advance(1));
  assert.deepEqual(calls,['first','ack','latest']);
});
test('if the latest debounce expires during a write, flush only after acknowledgement',async()=>{
  const clock=fakeClock(),debounce=createContentOrderDebouncer(clock.options),calls=[];
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  debounce.schedule(async()=>{calls.push('first');await gate;});
  const running=clock.advance(500);
  debounce.schedule(async()=>{calls.push('latest');});
  await Promise.all(clock.advance(800));
  assert.deepEqual(calls,['first']);
  release();await Promise.all(running);
  await Promise.all(clock.advance(0));
  assert.deepEqual(calls,['first','latest']);
});
