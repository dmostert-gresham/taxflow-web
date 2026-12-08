import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Trash2 } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { Budget, BudgetSummary } from './types'
import { useBooks } from './context'
import { useAccounts, useBooksSettings, financialYear } from './useBooks'
import { Loading, Empty, Modal, Field, Money } from './ui'

const MONTH = new Intl.DateTimeFormat('en', { month: 'short' })

interface EditRow { accountId: string; months: string[] }

/** SetBudget: twelve monthly amounts per income and expense account. */
export default function BudgetsPage() {
  const { companyId, base, canPost } = useBooks()
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const { data = [], isLoading } = useQuery({
    queryKey: ['budgets', companyId],
    queryFn: async () => (await api.get<ApiResponse<BudgetSummary[]>>(`${base}/budgets`)).data.data,
  })
  return (
    <div className="space-y-3">
      {canPost && <div className="flex justify-end"><button className="btn-primary" onClick={() => setEditing('new')}><Plus size={15} className="inline mr-1" />New budget</button></div>}
      {isLoading ? <Loading /> : data.length === 0 ? <Empty title="No budgets yet">A budget sets monthly targets per account; compare it with actuals under Reports.</Empty> : (
        <div className="card divide-y divide-slate-50">
          {data.map((b) => (
            <button key={b.id} className="w-full text-left p-3 hover:bg-slate-50 flex justify-between" onClick={() => setEditing(b.id)}>
              <span className="font-medium">{b.name}</span><span className="text-sm text-slate-500">from {b.yearStart.slice(0, 7)}</span>
            </button>))}
        </div>
      )}
      {editing && <BudgetEditor id={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function BudgetEditor({ id, onClose }: { id?: number; onClose: () => void }) {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const { data: accounts = [] } = useAccounts(companyId)
  const { data: settings } = useBooksSettings(companyId)
  const { data: existing, isLoading } = useQuery({
    queryKey: ['budget', companyId, id], enabled: !!id,
    queryFn: async () => (await api.get<ApiResponse<Budget>>(`${base}/budgets/${id}`)).data.data,
  })
  const [form, setForm] = useState<{ name: string; yearStart: string; rows: EditRow[] } | null>(null)
  const pl = accounts.filter((a) => (a.type === 'INCOME' || a.type === 'EXPENSE') && a.status === 'ACTIVE')
  if (!form && (existing || !id) && settings) {
    const fy = financialYear(settings.financialYearEndMonth)
    setForm(existing
      ? { name: existing.name, yearStart: existing.yearStart.slice(0, 7), rows: existing.lines.map((l) => ({ accountId: String(l.accountId), months: l.months.map(String) })) }
      : { name: `Budget ${fy.from.slice(0, 4)}/${String(Number(fy.from.slice(0, 4)) + 1).slice(2)}`, yearStart: fy.from.slice(0, 7), rows: [] })
  }
  const save = useMutation({
    mutationFn: () => {
      const body = { name: form!.name, yearStart: `${form!.yearStart}-01`,
        lines: form!.rows.filter((r) => r.accountId).map((r) => ({ accountId: Number(r.accountId), months: r.months.map((m) => Number(m) || 0) })) }
      return id ? api.put(`${base}/budgets/${id}`, body) : api.post(`${base}/budgets`, body)
    },
    onSuccess: () => { toast.success('Budget saved'); qc.invalidateQueries({ queryKey: ['budgets', companyId] }); qc.invalidateQueries({ queryKey: ['budget', companyId, id] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: () => api.delete(`${base}/budgets/${id}`),
    onSuccess: () => { toast.success('Budget deleted'); qc.invalidateQueries({ queryKey: ['budgets', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  if ((id && isLoading) || !form) return <Modal title="Budget" onClose={onClose}><Loading /></Modal>
  const [y, m] = form.yearStart.split('-').map(Number)
  const months = Array.from({ length: 12 }, (_, i) => MONTH.format(new Date(y, m - 1 + i, 1)))
  const setRow = (i: number, r: EditRow) => setForm({ ...form, rows: form.rows.map((x, j) => (j === i ? r : x)) })
  const used = new Set(form.rows.map((r) => r.accountId))
  return (
    <Modal wide title={id ? form.name : 'New budget'} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <fieldset disabled={!canPost} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name"><input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="First month"><input required type="month" className="input" value={form.yearStart} onChange={(e) => setForm({ ...form, yearStart: e.target.value })} /></Field>
          </div>
          <div className="overflow-x-auto">
            <table className="text-xs">
              <thead className="text-slate-400"><tr><th className="text-left min-w-[12rem]">Account</th>{months.map((mo, i) => <th key={i} className="px-1">{mo}</th>)}<th className="px-1 text-right">Year</th><th /></tr></thead>
              <tbody>{form.rows.map((r, i) => (
                <tr key={i}>
                  <td className="pr-1 py-0.5"><select required className="input py-1 text-xs" value={r.accountId} onChange={(e) => setRow(i, { ...r, accountId: e.target.value })}>
                    <option value="">Choose…</option>
                    {pl.filter((a) => a.id === Number(r.accountId) || !used.has(String(a.id))).map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select></td>
                  {r.months.map((v, k) => (
                    <td key={k} className="px-0.5"><input className="input py-1 text-xs w-20 text-right" inputMode="decimal" value={v}
                      onChange={(e) => setRow(i, { ...r, months: r.months.map((x, j) => (j === k ? e.target.value : x)) })}
                      onBlur={() => k === 0 && r.months.slice(1).every((x) => !x) && v && setRow(i, { ...r, months: Array(12).fill(v) })} /></td>))}
                  <td className="px-1 text-right"><Money value={r.months.reduce((s, x) => s + (Number(x) || 0), 0)} /></td>
                  <td><button type="button" className="btn-ghost px-1" aria-label="Remove" onClick={() => setForm({ ...form, rows: form.rows.filter((_, j) => j !== i) })}><Trash2 size={13} /></button></td>
                </tr>))}</tbody>
            </table>
          </div>
          <button type="button" className="btn-ghost text-sm" onClick={() => setForm({ ...form, rows: [...form.rows, { accountId: '', months: Array(12).fill('') }] })}>
            <Plus size={14} className="inline mr-1" />Add account</button>
          <p className="text-xs text-slate-400">Enter income and expenses as positive amounts. Typing only the first month fills the rest of the year.</p>
        </fieldset>
        {canPost && (
          <div className="flex justify-end gap-2">
            {id && <button type="button" className="btn-outline text-red-600" onClick={() => remove.mutate()}>Delete</button>}
            <button className="btn-primary" disabled={save.isPending}>Save</button>
          </div>
        )}
      </form>
    </Modal>
  )
}
