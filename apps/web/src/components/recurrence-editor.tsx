import { Button } from './ui/button';
export type Weekday='MO'|'TU'|'WE'|'TH'|'FR'|'SA'|'SU';
export type Unit='day'|'week'|'month'|'year';
export type Rule =
  | {mode:'calendar';frequency:'daily';interval:number}
  | {mode:'calendar';frequency:'weekly';interval:number;weekdays:Weekday[]}
  | {mode:'calendar';frequency:'monthly';interval:number;monthDays:number[]}
  | {mode:'calendar';frequency:'yearly';interval:number;dates:{month:number;day:number}[]}
  | {mode:'after_completion';interval:{value:number;unit:Unit}};
type Mode='none'|'daily'|'weekly'|'monthly'|'yearly'|'after_completion';
const week:[Weekday,string][]=[['MO','一'],['TU','二'],['WE','三'],['TH','四'],['FR','五'],['SA','六'],['SU','日']];
const units:Record<Unit,string>={day:'天',week:'周',month:'个月',year:'年'};
const field='h-10 min-w-0 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
function positive(v:number){return Number.isSafeInteger(v)&&v>=1&&v<=10000;}
function daysInMonth(month:number){return new Date(Date.UTC(2000,month,0)).getUTCDate();}
export function validateRule(rule:Rule|null):void{
  if(!rule)return;
  if(rule.mode==='after_completion'){
    if(!positive(rule.interval.value)||!Object.hasOwn(units,rule.interval.unit))throw new Error('请输入有效的重复间隔');
    return;
  }
  if(!positive(rule.interval))throw new Error('重复间隔必须为 1–10000 的整数');
  if(rule.frequency==='weekly'&&(!rule.weekdays.length||new Set(rule.weekdays).size!==rule.weekdays.length||rule.weekdays.some(d=>!week.some(([k])=>k===d))))throw new Error('至少选择一个有效的星期');
  if(rule.frequency==='monthly'&&(!rule.monthDays.length||new Set(rule.monthDays).size!==rule.monthDays.length||rule.monthDays.some(d=>!Number.isInteger(d)||d<1||d>31)))throw new Error('至少选择一个有效的日期');
  if(rule.frequency==='yearly'&&(!rule.dates.length||new Set(rule.dates.map(d=>d.month+':'+d.day)).size!==rule.dates.length||rule.dates.some(d=>!Number.isInteger(d.month)||!Number.isInteger(d.day)||d.month<1||d.month>12||d.day<1||d.day>daysInMonth(d.month))))throw new Error('请选择不重复且有效的年度日期');
}
export function describeRule(rule:Rule|null|undefined):string{
  if(!rule)return '不重复';
  if(rule.mode==='after_completion')return '完成后 '+rule.interval.value+' '+units[rule.interval.unit];
  const prefix='每 '+rule.interval;
  if(rule.frequency==='daily')return prefix+' 天';
  if(rule.frequency==='weekly')return prefix+' 周 · 周'+week.filter(([key])=>rule.weekdays.includes(key)).map(([,label])=>label).join('、');
  if(rule.frequency==='monthly')return prefix+' 个月 · '+rule.monthDays.join('、')+' 日';
  return prefix+' 年 · '+rule.dates.map(d=>d.month+'月'+d.day+'日').join('、');
}
function seed(mode:Mode,firstDate:string):Rule|null{
  const month=Number(firstDate.slice(5,7))||1,day=Number(firstDate.slice(8,10))||1;
  const weekday=firstDate?week[(new Date(firstDate+'T00:00:00Z').getUTCDay()+6)%7]?.[0]??'MO':'MO';
  switch(mode){
    case 'none':return null;
    case 'daily':return {mode:'calendar',frequency:'daily',interval:1};
    case 'weekly':return {mode:'calendar',frequency:'weekly',interval:1,weekdays:[weekday]};
    case 'monthly':return {mode:'calendar',frequency:'monthly',interval:1,monthDays:[day]};
    case 'yearly':return {mode:'calendar',frequency:'yearly',interval:1,dates:[{month,day}]};
    case 'after_completion':return {mode:'after_completion',interval:{value:1,unit:'month'}};
  }
}
export function RecurrenceEditor({value,firstDate,onChange,disabled=false,required=false}:{value:Rule|null;firstDate:string;onChange:(r:Rule|null)=>void;disabled?:boolean;required?:boolean}){
  const mode:Mode=!value?'none':value.mode==='after_completion'?'after_completion':value.frequency;
  return <fieldset disabled={disabled} className="space-y-3">
    <legend className="text-sm font-medium text-stone-700">重复规则</legend>
    <label className="block min-w-0 space-y-1.5 text-sm font-medium text-stone-700">方式<select className={field} required={required} value={required&&mode==='none'?'':mode} onChange={e=>onChange(seed((e.target.value||'none') as Mode,firstDate))}>{required?<option value="" disabled>请选择重复方式</option>:<option value="none">不重复</option>}<option value="daily">按天</option><option value="weekly">按周</option><option value="monthly">按月</option><option value="yearly">按年</option><option value="after_completion">完成后重复</option></select></label>
    {value&&<label className="block min-w-0 space-y-1.5 text-sm font-medium text-stone-700">间隔<input className={field} type="number" required min={1} max={10000} step={1} value={value.mode==='after_completion'?value.interval.value:value.interval} onChange={e=>{const n=Number(e.target.value);onChange(value.mode==='after_completion'?{...value,interval:{...value.interval,value:n}}:{...value,interval:n});}}/></label>}
    {value?.mode==='after_completion'&&<label className="block text-sm">单位<select className={field} value={value.interval.unit} onChange={e=>onChange({...value,interval:{...value.interval,unit:e.target.value as Unit}})}>{Object.entries(units).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
    {value?.mode==='calendar'&&value.frequency==='weekly'&&<div className="flex flex-wrap gap-2">{week.map(([key,label])=><label key={key} className="flex gap-1 text-sm"><input type="checkbox" checked={value.weekdays.includes(key)} onChange={e=>onChange({...value,weekdays:e.target.checked?[...value.weekdays,key]:value.weekdays.filter(d=>d!==key)})}/>周{label}</label>)}</div>}
    {value?.mode==='calendar'&&value.frequency==='monthly'&&<div className="grid grid-cols-5 gap-2 sm:grid-cols-7">{Array.from({length:31},(_,i)=>i+1).map(day=><label key={day} className="flex items-center gap-1 rounded-lg bg-stone-50 p-1.5 text-xs"><input type="checkbox" checked={value.monthDays.includes(day)} onChange={e=>onChange({...value,monthDays:e.target.checked?[...value.monthDays,day].sort((a,b)=>a-b):value.monthDays.filter(d=>d!==day)})}/>{day}</label>)}</div>}
    {value?.mode==='calendar'&&value.frequency==='yearly'&&<div className="space-y-2">{value.dates.map((date,index)=><div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2" key={index}><select aria-label="月份" className={field} value={date.month} onChange={e=>{const month=Number(e.target.value);onChange({...value,dates:value.dates.map((d,i)=>i===index?{month,day:Math.min(d.day,daysInMonth(month))}:d)});}}>{Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>{i+1}月</option>)}</select><select aria-label="日期" className={field} value={date.day} onChange={e=>onChange({...value,dates:value.dates.map((d,i)=>i===index?{...d,day:Number(e.target.value)}:d)})}>{Array.from({length:daysInMonth(date.month)},(_,i)=><option key={i+1} value={i+1}>{i+1}日</option>)}</select><Button disabled={value.dates.length===1} onClick={()=>onChange({...value,dates:value.dates.filter((_,i)=>i!==index)})}>移除</Button></div>)}<Button disabled={value.dates.length>=366} onClick={()=>{for(let month=1;month<=12;month++)for(let day=1;day<=daysInMonth(month);day++)if(!value.dates.some(d=>d.month===month&&d.day===day)){onChange({...value,dates:[...value.dates,{month,day}]});return;}}}>增加日期</Button></div>}
    {value&&<p className="text-xs text-stone-500">{describeRule(value)}；{value.mode==='calendar'?'不存在的日历日期自动跳过。':'以实际完成日期计算下一次任务。'}</p>}
  </fieldset>;
}
