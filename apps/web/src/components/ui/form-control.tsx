import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

export const controlClass='h-10 min-w-0 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-stone-50 disabled:opacity-60';
export const textareaClass='min-h-24 min-w-0 w-full resize-y rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-stone-50 disabled:opacity-60';
export function TextInput({className,...props}:InputHTMLAttributes<HTMLInputElement>){return <input {...props} className={cn(controlClass,className)}/>;}
export function FormSelect({className,...props}:SelectHTMLAttributes<HTMLSelectElement>){return <select {...props} className={cn(controlClass,className)}/>;}
export function TextArea({className,...props}:TextareaHTMLAttributes<HTMLTextAreaElement>){return <textarea {...props} className={cn(textareaClass,className)}/>;}
