type OrderedEntry={id:string;version:number;sortOrder:number};
export function nextContentOrder(entries:readonly OrderedEntry[]):number;
export function contentReorderPlan(entries:readonly OrderedEntry[],sourceId:string,targetId:string,after?:boolean):OrderedEntry[];
export function projectContentOrder<T extends OrderedEntry>(entries:readonly T[],plan:readonly OrderedEntry[]):T[];
export function contentOrderDiff(confirmed:readonly OrderedEntry[],desired:readonly OrderedEntry[]):OrderedEntry[];
export function createContentOrderDebouncer(options?:{delay?:number;now?:()=>number;setTimer?:(fn:()=>Promise<void>,ms:number)=>number;clearTimer?:(id:number)=>void}):{schedule(task:()=>Promise<void>):void;cancel():void};
