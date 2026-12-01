import type { FormEvent, ReactNode } from 'react';
import { FormDrawer } from './form-drawer';
import { Button } from './button';
/** Shared record editor with standard drawer layout. */
export function RecordEditorModal({ title, busy, onClose, onSubmit, children, error, submitLabel = '保存', submitDisabled = false }: {
  title: string; busy: boolean; onClose: () => void; onSubmit: (event: FormEvent) => void;
  children: ReactNode; error?: string; submitLabel?: string; submitDisabled?: boolean;
}) {
  return <FormDrawer title={title} busy={busy} onClose={onClose} onSubmit={onSubmit} footer={<div className="space-y-3">
    {error?<p role="alert" className="max-h-24 overflow-y-auto rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>:null}
    <div className="flex flex-wrap items-center justify-end gap-2"><Button variant="secondary" disabled={busy} onClick={onClose}>取消</Button><Button type="submit" variant="primary" disabled={busy||submitDisabled}>{busy?'处理中…':submitLabel}</Button></div>
  </div>}><fieldset disabled={busy} className="min-w-0 space-y-4">{children}</fieldset></FormDrawer>;
}
