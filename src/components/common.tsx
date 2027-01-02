import { cloneElement, useId, useRef, type ReactElement, type ReactNode } from 'react'
import { Inbox } from 'lucide-react'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { useLaagStore } from '../stores/useLaagStore'

export function PageHeading({ eyebrow, title, description, action, className = '' }: { eyebrow?: string; title: string; description?: string; action?: ReactNode; className?: string }) {
  return <header className={`page-heading ${className}`}><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{description && <p className="muted">{description}</p>}</div>{action}</header>
}
export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><Inbox size={28} /></span><h3>{title}</h3><p className="muted">{description}</p>{action}</div>
}
export function Field({ label, children, hint }: { label: string; children: ReactElement<{ id?: string; 'aria-describedby'?: string }>; hint?: string }) {
  const id = useId()
  return <div className="field"><label htmlFor={id}>{label}</label>{cloneElement(children, { id, 'aria-describedby': hint ? `${id}-hint` : undefined })}{hint && <small id={`${id}-hint`} className="muted">{hint}</small>}</div>
}
export function MoneyField({ label, value, onChange }: { label: string; value: string; onChange(value: string): void }) {
  return <Field label={label}><Input required inputMode="decimal" value={value} onChange={e => onChange(e.target.value)} placeholder="0.00" /></Field>
}
export function Modal({ title, description = 'Changes are saved automatically on this device.', children, onClose, focusTitle = false, className = '' }: { title: string; description?: string; children: ReactNode; onClose(): void; focusTitle?: boolean; className?: string }) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const busy = useLaagStore(s => s.busy)
  const error = useLaagStore(s => s.error)
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose() }}><DialogContent className={`laag-dialog ${className}`} showCloseButton={!busy} onOpenAutoFocus={focusTitle ? event => { event.preventDefault(); titleRef.current?.focus({ preventScroll: true }) } : undefined}><DialogHeader><DialogTitle ref={titleRef} tabIndex={focusTitle ? -1 : undefined}>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader><FormError error={error} />{children}</DialogContent></Dialog>
}
export function FormActions({ onCancel }: { onCancel(): void }) {
  const busy = useLaagStore(s => s.busy)
  return <div className="form-actions"><Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save'}</Button></div>
}
export function FormError({ error }: { error: string | null }) {
  return error ? <p role="alert" className="notice error">{error}</p> : null
}
export function ConfirmDialog({ title, description, onConfirm, onClose }: { title: string; description: string; onConfirm(): Promise<boolean>; onClose(): void }) {
  const busy = useLaagStore(s => s.busy)
  return <Modal title={title} description={description} onClose={onClose}><div className="form-actions"><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={async () => { if (await onConfirm()) onClose() }}>Confirm</Button></div></Modal>
}
export function Progress({ value, label, warning = false }: { value: number; label: string; warning?: boolean }) {
  const id = useId()
  return <div className={`progress ${warning ? 'warning-progress' : ''}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={Math.max(100, Math.round(value * 100))} id={id}><span style={{ width: `${Math.max(0, Math.min(value, 1)) * 100}%` }} /></div>
}
