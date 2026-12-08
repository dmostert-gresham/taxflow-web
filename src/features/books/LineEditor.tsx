import { Plus, Trash2 } from 'lucide-react'
import { Money } from './ui'
import type { LedgerAccount, TrackingCategory, Item, Project } from './types'
import { TrackingPicker } from './TrackingPicker'
import { VAT_CODES } from './types'

export interface EditLine { description: string; quantity: string; unitPrice: string; accountId: string; vatCode: string; tracking: number[]; itemId: string; projectId: string }
export const blankLine = (): EditLine => ({ description: '', quantity: '1', unitPrice: '', accountId: '', vatCode: '', tracking: [], itemId: '', projectId: '' })

const VAT_BEARING = ['STANDARD', 'CAPITAL_GOODS']

/** Line items for invoices, quotes and repeating invoices. Prices exclude VAT; VAT is 15% on standard lines. */
export function LineEditor({ lines, onChange, accounts, vatRegistered, purchases, tracking = [], items = [], projects = [] }: {
  lines: EditLine[]; onChange: (l: EditLine[]) => void; accounts: LedgerAccount[]; vatRegistered: boolean; purchases?: boolean
  /** Tracking categories to tag lines with (invoices and bills only). */
  tracking?: TrackingCategory[]
  /** Items to pick from; picking one fills description, price and account. */
  items?: Item[]
  projects?: Project[]
}) {
  // Sales lines go to income; bill lines to expenses or (for equipment etc.) ordinary asset accounts.
  const income = accounts.filter((a) => a.status === 'ACTIVE' && !a.systemRole && (purchases
    ? a.type === 'EXPENSE' || a.type === 'ASSET' : a.type === 'INCOME'))
  const set = (i: number, patch: Partial<EditLine>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const vatOf = (l: EditLine) => {
    const code = l.vatCode || accounts.find((a) => String(a.id) === l.accountId)?.defaultVat || 'NO_VAT'
    const net = (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0)
    return vatRegistered && VAT_BEARING.includes(code) ? Math.round(net * 15) / 100 : 0
  }
  const subtotal = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0), 0)
  const vat = lines.reduce((s, l) => s + vatOf(l), 0)

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400">
              {items.length > 0 && <th className="py-1 pr-2 w-32">Item</th>}<th className="py-1 pr-2">Description</th><th className="py-1 pr-2 w-20">Qty</th>
              <th className="py-1 pr-2 w-28">Unit price</th><th className="py-1 pr-2 w-48">Account</th>
              {vatRegistered && <th className="py-1 pr-2 w-36">VAT</th>}<th className="py-1 w-28 text-right">Amount</th><th />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={i} className="align-top">
                {items.length > 0 && (
                  <td className="pr-2 py-1">
                    <select className="input py-1.5" value={l.itemId} onChange={(e) => {
                      const it = items.find((x) => String(x.id) === e.target.value)
                      if (!it) { set(i, { itemId: '' }); return }
                      const price = purchases ? it.purchasePrice : it.salePrice
                      const acct = purchases ? (it.tracked ? it.inventoryAccountId : it.purchaseAccountId) : it.salesAccountId
                      set(i, { itemId: String(it.id), description: l.description || it.name, unitPrice: price != null ? String(price) : l.unitPrice,
                        accountId: acct ? String(acct) : l.accountId })
                    }}>
                      <option value="">—</option>
                      {items.filter((it) => it.status === 'ACTIVE' || String(it.id) === l.itemId).map((it) => <option key={it.id} value={it.id}>{it.code}</option>)}
                    </select>
                    {l.itemId && items.find((x) => String(x.id) === l.itemId)?.tracked &&
                      <div className="text-[11px] text-slate-400 mt-0.5">{items.find((x) => String(x.id) === l.itemId)!.quantityOnHand} in stock</div>}
                  </td>
                )}
                <td className="pr-2 py-1"><input className="input py-1.5" value={l.description} onChange={(e) => set(i, { description: e.target.value })} required /></td>
                <td className="pr-2 py-1"><input className="input py-1.5" inputMode="decimal" value={l.quantity} onChange={(e) => set(i, { quantity: e.target.value })} required /></td>
                <td className="pr-2 py-1"><input className="input py-1.5" inputMode="decimal" value={l.unitPrice} onChange={(e) => set(i, { unitPrice: e.target.value })} required /></td>
                <td className="pr-2 py-1">
                  <select className="input py-1.5" value={l.accountId} onChange={(e) => set(i, { accountId: e.target.value })} required>
                    <option value="">Choose…</option>
                    {income.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}
                  </select>
                  {tracking.length > 0 && <div className="mt-1"><TrackingPicker categories={tracking} value={l.tracking} onChange={(t) => set(i, { tracking: t })} /></div>}
                  {projects.some((p) => p.status === 'IN_PROGRESS' || String(p.id) === l.projectId) && (
                    <select className="input py-1 mt-1 text-xs" value={l.projectId} onChange={(e) => set(i, { projectId: e.target.value })} aria-label="Project">
                      <option value="">No project</option>
                      {projects.filter((p) => p.status === 'IN_PROGRESS' || String(p.id) === l.projectId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>)}
                </td>
                {vatRegistered && (
                  <td className="pr-2 py-1">
                    <select className="input py-1.5" value={l.vatCode} onChange={(e) => set(i, { vatCode: e.target.value })}>
                      <option value="">Account default</option>
                      {VAT_CODES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ').toLowerCase()}</option>)}
                    </select>
                  </td>
                )}
                <td className="py-1 text-right pt-3"><Money value={(Number(l.quantity) || 0) * (Number(l.unitPrice) || 0)} /></td>
                <td className="py-1 pl-1">
                  <button type="button" className="btn-ghost px-2" aria-label="Remove line" disabled={lines.length === 1}
                          onClick={() => onChange(lines.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-start justify-between">
        <button type="button" className="btn-ghost text-sm" onClick={() => onChange([...lines, blankLine()])}>
          <Plus size={14} className="inline mr-1" />Add line
        </button>
        <div className="text-sm space-y-1 text-right">
          <div>Subtotal <Money value={subtotal} className="ml-4" /></div>
          {vatRegistered && <div>VAT 15% <Money value={vat} className="ml-4" /></div>}
          <div className="font-semibold">Total <Money value={subtotal + vat} className="ml-4" /></div>
        </div>
      </div>
    </div>
  )
}

export function toLineRequests(lines: EditLine[]) {
  return lines.map((l) => ({
    description: l.description.trim(), quantity: Number(l.quantity), unitPrice: Number(l.unitPrice),
    accountId: Number(l.accountId), vatCode: l.vatCode || undefined,
    trackingOptionIds: l.tracking.length ? l.tracking : undefined,
    itemId: l.itemId ? Number(l.itemId) : undefined,
    projectId: l.projectId ? Number(l.projectId) : undefined,
  }))
}

export function fromSalesLines(lines?: { description: string; quantity: number; unitPrice: number; accountId: number; vatCode?: string; trackingOptionIds?: number[]; itemId?: number; projectId?: number }[]): EditLine[] {
  if (!lines?.length) return [blankLine()]
  return lines.map((l) => ({ description: l.description, quantity: String(l.quantity), unitPrice: String(l.unitPrice),
    accountId: l.accountId ? String(l.accountId) : '', vatCode: l.vatCode ?? '', tracking: l.trackingOptionIds ?? [], itemId: l.itemId ? String(l.itemId) : '', projectId: l.projectId ? String(l.projectId) : '' }))
}
