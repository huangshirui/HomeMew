import { Lock } from 'lucide-react';
import type { ReactNode } from 'react';

/** Passive marker only. A group-level eye controls reveal/unlock. */
export function EncryptedFieldLabel({children}:{children:ReactNode}){
  return <span className="inline-flex items-center gap-1">{children}<Lock className="size-3 shrink-0 text-stone-400" role="img" aria-label="加密字段"/></span>;
}
