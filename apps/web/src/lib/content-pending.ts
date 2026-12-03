// In-memory only. Never persist drafts or content outside the current scope.
const pending=new Set<object>();
export function hasPendingContent(){return pending.size>0;}
function unload(e:BeforeUnloadEvent){if(hasPendingContent()){e.preventDefault();e.returnValue='';}}
export function markContentPending(owner:object,value:boolean){
  const had=hasPendingContent();
  if(value)pending.add(owner);else pending.delete(owner);
  if(!had&&hasPendingContent())window.addEventListener('beforeunload',unload);
  if(had&&!hasPendingContent())window.removeEventListener('beforeunload',unload);
}
export function confirmContentLeave(){
  return !hasPendingContent()||window.confirm('有尚未确认保存的内容。离开可能丢失修改，已发送的请求仍可能完成。确定离开？');
}
