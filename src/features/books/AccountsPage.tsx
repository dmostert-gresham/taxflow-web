import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { LedgerAccount } from './types'
import { VAT_CODES } from './types'
import { useBooks } from './context'
import { useAccounts } from './useBooks'
import { Loading, StatusBadge, Modal, Field } from './ui'

const TYPES = ['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'] as const
const TAX_LINES = {
  INCOME: ['TRADING_INCOME', 'RENTAL_INCOME', 'INTEREST_INCOME', 'OTHER_INCOME'],
  EXPENSE: ['COST_OF_SALES', 'SALARIES_AND_WAGES', 'RENT_EXPENSE', 'REPAIRS_AND_MAINTENANCE', 'VEHICLE_EXPENSES',
    'TRAVEL_EXPENSES', 'PROFESSIONAL_FEES', 'INSURANCE', 'TELECOMMUNICATIONS', 'BANK_CHARGES', 'DEPRECIATION',
    'OTHER_DEDUCTIBLE_EXPENSE', 'NON_DEDUCTIBLE_EXPENSE', 'DRAWINGS', 'CAPITAL_EXPENDITURE'],
}
const label = (s?: string) => s?.replace(/_/g, ' ').toLowerCase() ?? ''

export default function AccountsPage() {
  const { companyId, base, canAdmin } = useBooks()
  const qc = useQueryClient()
  const { data = [], isLoading } = useAccounts(companyId)
  const [editing, setEditing] = useState<LedgerAccount | 'new' | null>(null)
  const archive = useMutation({
    mutationFn: (a: LedgerAccount) => api.post(`${base}/ledger/accounts/${a.id}/${a.status === 'ACTIVE' ? 'archive' : 'restore'}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ledger-accounts', companyId] }),
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  if (isLoading) return <Loading />
  return (
    <div className="space-y-4">
      {canAdmin && <div className="flex justify-end"><button className="btn-primary" onClick={() => setEditing('new')}><Plus size={15} className="inline mr-1" />New account</button></div>}
      {TYPES.map((t) => (
        <div key={t} className="card overflow-x-auto">
          <div className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400 border-b border-slate-100">{label(t)}</div>
          <table className="w-full text-sm">
            <tbody>
              {data.filter((a) => a.type === t).map((a) => (
                <tr key={a.id} className="border-b border-slate-50">
                  <td className="p-2 pl-4 w-20 font-mono text-slate-500">{a.code}</td>
                  <td className="p-2">{a.name}{a.systemRole && <span className="ml-2 badge-blue">system</span>}</td>
                  <td className="p-2 text-slate-500">{a.taxLine ? `tax: ${label(a.taxLine)}` : ''}</td>
                  <td className="p-2 text-slate-500">{a.defaultVat !== 'NO_VAT' && `VAT: ${label(a.defaultVat)}`}</td>
                  <td className="p-2"><StatusBadge status={a.status} /></td>
                  <td className="p-2 pr-4 text-right whitespace-nowrap">
                    {canAdmin && <button className="btn-ghost text-xs" onClick={() => setEditing(a)}>Edit</button>}
                    {canAdmin && !a.systemRole && <button className="btn-ghost text-xs" onClick={() => archive.mutate(a)}>{a.status === 'ACTIVE' ? 'Archive' : 'Restore'}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {editing && <AccountEditor account={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function AccountEditor({ account, onClose }: { account?: LedgerAccount; onClose: () => void }) {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const [f, setF] = useState({ code: account?.code ?? '', name: account?.name ?? '', type: account?.type ?? 'EXPENSE',
    taxLine: account?.taxLine ?? '', defaultVat: account?.defaultVat ?? 'NO_VAT' })
  const pl = f.type === 'INCOME' || f.type === 'EXPENSE'
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, taxLine: pl ? f.taxLine : undefined }
      return account ? api.put(`${base}/ledger/accounts/${account.id}`, body) : api.post(`${base}/ledger/accounts`, body)
    },
    onSuccess: () => { toast.success('Account saved'); qc.invalidateQueries({ queryKey: ['ledger-accounts', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal title={account ? `Edit ${account.code} ${account.name}` : 'New account'} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Code"><input className="input" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required /></Field>
          <div className="col-span-2"><Field label="Name"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field></div>
        </div>
        <Field label="Type">
          <select className="input" value={f.type} disabled={!!account} onChange={(e) => setF({ ...f, type: e.target.value as LedgerAccount['type'], taxLine: '' })}>
            {TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}
          </select>
        </Field>
        {pl && (
          <Field label="Company tax line" hint="Where this account lands on the company tax return">
            <select className="input" value={f.taxLine} onChange={(e) => setF({ ...f, taxLine: e.target.value })} required>
              <option value="">Choose…</option>
              {TAX_LINES[f.type as 'INCOME' | 'EXPENSE'].map((t) => <option key={t} value={t}>{label(t)}</option>)}
            </select>
          </Field>
        )}
        <Field label="Default VAT">
          <select className="input" value={f.defaultVat} onChange={(e) => setF({ ...f, defaultVat: e.target.value })}>
            {VAT_CODES.map((c) => <option key={c} value={c}>{label(c)}</option>)}
          </select>
        </Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>Save</button></div>
      </form>
    </Modal>
  )
}
