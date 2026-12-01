import type { FormEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useModalScrollLock } from '../../lib/modal-scroll';
import { showScrollbarWhileScrolling } from './modal-behavior';
import { Button } from './button';

/** Existing HomeMew editor pattern: mobile bottom sheet, centered desktop dialog. */
export function RecordEditorModal({ title, busy, onClose, onSubmit, children, error, submitLabel = '保存', submitDisabled = false }: {
  title: string; busy: boolean; onClose: () => void; onSubmit: (event: FormEvent) => void;
  children: ReactNode; error?: string; submitLabel?: string; submitDisabled?: boolean;
}) {
  useModalScrollLock();
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/45 sm:items-center sm:p-6"
      role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <form onSubmit={onSubmit} role="dialog" aria-modal="true" aria-label={title}
        onScroll={showScrollbarWhileScrolling}
        className="max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto overscroll-contain scrollbar-overlay rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button variant="ghost" size="icon" aria-label="关闭" disabled={busy} onClick={onClose}><X className="size-5" /></Button>
        </div>
        <fieldset disabled={busy} className="min-w-0 space-y-4">{children}</fieldset>
        {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-100 pt-4">
          <Button variant="secondary" disabled={busy} onClick={onClose}>取消</Button>
          <Button type="submit" variant="primary" disabled={busy || submitDisabled}>{busy ? '处理中…' : submitLabel}</Button>
        </div>
      </form>
    </div>, document.body
  );
}
