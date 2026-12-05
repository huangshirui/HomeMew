import {useEffect,useRef,useState,type FormEvent,type ReactNode,type Dispatch,type SetStateAction} from 'react';
import {useHousehold} from './household-provider';
import {EventEditor,draftFromEvent,eventPayload,type EventRecord,type EventDraft} from '../pages/calendar-page';
import {TaskEditor,draftFromTask,taskPayload,type TaskRecord,type TaskDraft} from '../pages/tasks-page';
import {DayEditor,draftFromRecord,updatePayload,type DayRecord,type DayDraft} from '../pages/days-page';
import {WishEditor,draftFromWish,payload as wishPayload,type WishRecord,type WishDraft} from '../pages/wishes-page';
import {DomainEditor,draftFor,payloadFor,type DomainRecord,type Draft,type ModelKey} from '../pages/domain-page';
import {presentationToSave,type RecordIcon,type RecordIconDraft,type IconModel} from './record-icon';
import {FormDrawer} from './ui/form-drawer';
import {Button} from './ui/button';
import {apiRequest} from '../lib/api-client';
import {householdErrorMessage} from '../lib/user-facing-error';
import {isAuthorityError} from '../lib/list-authority';

const supported=['event','task','day_record','wish','activity','goal','habit','anniversary'] as const;
export type OpenableModel=typeof supported[number];
export function isOpenableModel(key:string):key is OpenableModel{return supported.some(model=>model===key);}
type RecordBase={id:string;version:number;presentation?:{icon?:RecordIcon|null};name?:string;summary?:string;title?:string;anchorDate?:string;kind?:string};
type Props={spaceId:string;modelKey:OpenableModel;recordId:string;timezone:string;onClose:()=>void;onSaved:(record:RecordBase)=>void;onDenied:()=>void};
type EditorProps<R,D>={record:R;draft:D;setDraft:Dispatch<SetStateAction<D|null>>;busy:boolean;error:string;save:(e:FormEvent)=>void;close:()=>void};
type SessionProps<R extends RecordBase,D extends {icon:RecordIconDraft}>=Props&{
  draftFor:(r:R)=>D;payload:(d:D,r:R)=>Record<string,unknown>;canEdit:(r:R)=>boolean;
  render:(p:EditorProps<R,D>)=>ReactNode;
};
/** One fresh authorized GET on click, then a versioned PATCH. No eager hydration or relation writes. */
function Session<R extends RecordBase,D extends {icon:RecordIconDraft}>(props:SessionProps<R,D>){
  const {spaceId,modelKey,recordId,onClose}=props;
  const [record,setRecord]=useState<R|null>(null),[draft,setDraft]=useState<D|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const latest=useRef(props);latest.current=props;
  const mounted=useRef(false);
  const writing=useRef(false);
  const url=`/api/lifespace/core/v1/spaces/${encodeURIComponent(spaceId)}/models/${modelKey}/records/${encodeURIComponent(recordId)}`;
  useEffect(()=>{
    mounted.current=true;let cancelled=false;
    setRecord(null);setDraft(null);setError('');
    void apiRequest<R>(url).then(r=>{if(!cancelled){setRecord(r);setDraft(latest.current.draftFor(r));}}).catch(cause=>{
      if(!cancelled){setError(householdErrorMessage(cause,'无法打开记录'));if(isAuthorityError(cause))latest.current.onDenied();}
    });
    return()=>{cancelled=true;mounted.current=false;};
  },[url,retry]);
  async function save(e:FormEvent){
    e.preventDefault();if(!record||!draft||writing.current||!latest.current.canEdit(record))return;
    writing.current=true;setBusy(true);setError('');
    try{
      const data=latest.current.payload(draft,record);
      const presentation=await presentationToSave(spaceId,modelKey as IconModel,draft.icon,record.presentation?.icon);
      if(!mounted.current)return;
      const saved=await apiRequest<R>(url,{method:'PATCH',body:JSON.stringify({...data,...presentation,version:record.version})});
      if(mounted.current){latest.current.onSaved(saved);latest.current.onClose();}
    }catch(cause){if(mounted.current){
      setError(householdErrorMessage(cause,'保存失败，请重试'));
      if(isAuthorityError(cause)){setRecord(null);setDraft(null);latest.current.onDenied();}
    }}finally{writing.current=false;if(mounted.current)setBusy(false);}
  }
  if(record&&draft)return props.render({record,draft,setDraft,busy,error,save:e=>void save(e),close:()=>{if(!writing.current)onClose();}});
  return <FormDrawer title="记录详情" onClose={onClose} onSubmit={e=>e.preventDefault()} footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>关闭</Button>{error?<Button onClick={()=>setRetry(v=>v+1)}>重试</Button>:null}</div>}>
    {error?<p role="alert" className="text-sm text-red-700">{error}</p>:<p role="status" className="text-sm text-stone-500">正在读取记录…</p>}
  </FormDrawer>;
}
export function RecordOpener(props:Props){
  const {members,currentFamily,user}=useHousehold();
  const writable=currentFamily?.id===props.spaceId && currentFamily.role!=='viewer';
  const personId=members.find(m=>m.userId===user?.id)?.personId??null;
  const people=members.filter(m=>m.personId);
  if(currentFamily?.id!==props.spaceId)return null;
  const common={...props};
  switch(props.modelKey){
    case 'event':return <Session<EventRecord,EventDraft> {...common} draftFor={r=>draftFromEvent(r,props.timezone)} payload={(d,r)=>eventPayload(d,r.location)} canEdit={()=>writable}
      render={p=><EventEditor draft={p.draft} editing={p.record} spaceId={props.spaceId} members={people} canWrite={writable} saving={p.busy} error={p.error} onChange={p.setDraft} onClose={p.close} onSave={p.save}/>}/>;
    case 'task':return <Session<TaskRecord,TaskDraft> {...common} draftFor={draftFromTask} payload={taskPayload} canEdit={()=>writable}
      render={p=><TaskEditor draft={p.draft} editing={p.record} spaceId={props.spaceId} members={people} canWrite={writable} saving={p.busy} error={p.error} onChange={p.setDraft} onClose={p.close} onSave={p.save}/>}/>;
    case 'day_record':return <Session<DayRecord,DayDraft> {...common} draftFor={draftFromRecord} payload={(d,r)=>updatePayload(r,d)} canEdit={r=>writable&&r.status!=='archived'}
      render={p=><DayEditor draft={p.draft} editing={p.record} spaceId={props.spaceId} members={people} canWrite={writable} saving={p.busy} error={p.error} onChange={p.setDraft} onClose={p.close} onSave={p.save}/>}/>;
    case 'wish':return <Session<WishRecord,WishDraft> {...common} draftFor={draftFromWish} payload={wishPayload} canEdit={r=>writable&&!!personId&&r.ownerPersonId===personId}
      render={p=><WishEditor draft={p.draft} editing={p.record} spaceId={props.spaceId} currentPersonId={personId} canWrite={writable&&!!personId} saving={p.busy} error={p.error} onChange={p.setDraft} onClose={p.close} onSave={p.save}/>}/>;
    default:{const key:ModelKey=props.modelKey;
      const canEdit=(r:DomainRecord)=>writable&&(key!=='habit'||!!personId&&r.subjectPersonId===personId);
      return <Session<DomainRecord,Draft> {...common} draftFor={r=>draftFor(r,key)} payload={d=>payloadFor(key,d,true)} canEdit={canEdit}
        render={p=><DomainEditor modelKey={key} spaceId={props.spaceId} draft={p.draft} editing={p.record} members={people} canWrite={canEdit(p.record)} busy={p.busy} error={p.error} setDraft={p.setDraft} onClose={p.close} onSave={p.save}/>}/>;
    }
  }
}
