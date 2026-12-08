import { Loader2 } from 'lucide-react'
import clsx from 'clsx'
import { createPortal } from 'react-dom'
import { formatNAD } from '../../api/client'

/** Amounts in the base currency (N$) unless {@code currency} names another one. */
export function Money({ value, className, currency }: { value?: number | null; className?: string; currency?: string }) {
  const v = value ?? 0
  const foreign = currency && currency !== 'NAD'
  const text = foreign
    ? `${currency === 'ZAR' ? 'R' : currency + ' '}${Math.abs(v).toLocaleString('en-NA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : formatNAD(v)
  return <span className={clsx('tabular-nums', v < 0 && 'text-red-600', className)}>{v < 0 ? '-' : ''}{text}</span>
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-slate-400 py-16 justify-center">
      <Loader2 size={18} className="animate-spin" /> <span>{label}</span>
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card p-10 text-center text-slate-500 space-y-2">
      <p className="font-medium text-navy">{title}</p>
      {children && <div className="text-sm">{children}</div>}
    </div>
  )
}

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'badge-gray', AWAITING_PAYMENT: 'badge-orange', PAID: 'badge-green', VOIDED: 'badge-red',
  SENT: 'badge-blue', ACCEPTED: 'badge-green', DECLINED: 'badge-red', INVOICED: 'badge-green',
  ACTIVE: 'badge-green', PAUSED: 'badge-gray', ARCHIVED: 'badge-gray', POSTED: 'badge-green',
  FINALISED: 'badge-blue', FILED: 'badge-green', UNRECONCILED: 'badge-orange', RECONCILED: 'badge-green',
  INVITED: 'badge-blue', REMOVED: 'badge-gray', IN_PROGRESS: 'badge-blue', CLOSED: 'badge-gray',
}
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <span className={STATUS_BADGE[status] ?? 'badge-gray'}>{label ?? status.replace(/_/g, ' ').toLowerCase()}</span>
}

export function Tabs<T extends string>({ value, onChange, tabs }: {
  value: T; onChange: (v: T) => void; tabs: { id: T; label: string; count?: number }[]
}) {
  return (
    <div className="flex gap-1 border-b border-slate-200">
      {tabs.map((t) => (
        <button key={t.id} type="button" onClick={() => onChange(t.id)}
          className={clsx('px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors',
            value === t.id ? 'border-blue text-blue' : 'border-transparent text-slate-500 hover:text-navy')}>
          {t.label}{t.count != null && t.count > 0 && <span className="ml-1.5 badge-gray">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Modal({ title, onClose, children, wide }: {
  title: string; onClose: () => void; children: React.ReactNode; wide?: boolean
}) {
  return createPortal(
    <div className="fixed inset-0 z-50 bg-navy/30 flex items-start justify-center overflow-y-auto p-4 sm:p-10"
         onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={clsx('card w-full p-6 space-y-4', wide ? 'max-w-4xl' : 'max-w-lg')} role="dialog" aria-label={title}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-navy">{title}</h2>
          <button type="button" className="btn-ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-400 mt-1">{hint}</span>}
    </label>
  )
}

export const fmtDate = (d?: string) =>
  d ? new Date(d + (d.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-NA', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
