import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

type Toast = { message: string; kind: 'success' | 'error' };
const ToastContext = createContext<(message: string, kind?: Toast['kind']) => void>(()=>{});
export function useToast(){ return useContext(ToastContext); }
export function ToastProvider({children}:{children:ReactNode}){
  const [toast,setToast]=useState<Toast|null>(null);
  const timer=useRef<number|undefined>(undefined);
  const close=useCallback(()=>{window.clearTimeout(timer.current);setToast(null);},[]);
  const show=useCallback((message:string,kind:Toast['kind']='success')=>{
    window.clearTimeout(timer.current);setToast({message,kind});
    timer.current=window.setTimeout(close,kind==='success'?2500:6000);
  },[close]);
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  return <ToastContext.Provider value={show}>{children}{toast&&createPortal(
    <div role={toast.kind==='error'?'alert':'status'} className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 right-4 z-[100] mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-2xl bg-stone-800 px-4 py-3 text-sm text-white shadow-lg lg:bottom-6 lg:left-auto lg:right-6">
      {toast.kind==='success'?<CheckCircle2 className="size-5 shrink-0 text-emerald-300"/>:<AlertCircle className="size-5 shrink-0 text-amber-300"/>}
      <span className="break-words">{toast.message}</span><button type="button" className="shrink-0" aria-label="关闭提示" onClick={close}><X className="size-4"/></button>
    </div>,document.body)}</ToastContext.Provider>;
}
