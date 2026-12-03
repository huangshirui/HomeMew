type OrderedEntry={id:string;version:number;sortOrder:number};
export function nextContentOrder(entries:readonly OrderedEntry[]):number;
export function contentReorderPlan(entries:readonly OrderedEntry[],sourceId:string,targetId:string,after?:boolean):OrderedEntry[];
export function projectContentOrder<T extends OrderedEntry>(entries:readonly T[],plan:readonly OrderedEntry[]):T[];
