import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Trash2 } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { Journal, Depreciation } from './types'
import { useBooks } from './context'
import { useAccounts, useTracking, today } from './useBooks'
import { TrackingPicker } from './TrackingPicker'
import { Money, Loading, Empty, StatusBadge, Modal, Field, fmtDate } from './ui'

/** Manual journals plus the read-only journals other screens posted (invoices, bank, payments). */
export default function JournalsPage() {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Journal | 'new' | null>(null)
  const [viewing, setViewing] = useState<Journal | null>(null)
  const [depreciating, setDepreciating] = useState(false)
  const { data = [], isLoading } = useQuery({
    queryKey: ['journals', companyId],
    queryFn: async () => (await api.get<ApiResponse<Journal[]>>(`${base}/ledger/journals`)).data.data,
  })
  const act = useMutation({
    mutationFn: ({ id, what }: { id: number; what: 'post' | 'void' | 'delete' }) =>
      what === 'delete' ? api.delete(`${base}/ledger/journals/${id}`) : api.post(`${base}/ledger/journals/${id}/${what}`),
    onSuccess: (_, v) => { toast.success(v.what === 'post' ? 'Posted' : v.what === 'void' ? 'Voided' : 'Deleted'); setViewing(null); qc.invalidateQueries({ queryKey: ['journals', companyId] }) },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <div className="space-y-3">
      {canPost && <div className="flex justify-end gap-2">
        <button className="btn-outline" onClick={() => setDepreciating(true)}>Post depreciation</button>
        <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={15} className="inline mr-1" />New manual journal</button></div>}
      {isLoading ? <Loading /> : data.length === 0 ? <Empty title="No journals yet" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100">
              <tr><th className="p-3">Date</th><th className="p-3">Narration</th><th className="p-3">Source</th><th className="p-3 text-right">Amount</th><th className="p-3">Status</th></tr>
            </thead>
            <tbody>
              {data.map((j) => (
                <tr key={j.id} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => setViewing(j)}>
                  <td className="p-3 whitespace-nowrap">{fmtDate(j.date)}</td><td className="p-3">{j.narration}</td>
                  <td className="p-3 text-slate-500">{j.source.replace(/_/g, ' ').toLowerCase()}</td>
                  <td className="p-3 text-right"><Money value={j.totalDebits} /></td><td className="p-3"><StatusBadge status={j.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {viewing && (
        <Modal wide title={viewing.narration} onClose={() => setViewing(null)}>
          <div className="text-sm text-slate-500">{fmtDate(viewing.date)} · {viewing.source.replace(/_/g, ' ').toLowerCase()} · <StatusBadge status={viewing.status} /></div>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400"><tr><th>Account</th><th>Description</th><th>VAT</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead>
            <tbody>{viewing.lines.map((l, i) => (
              <tr key={i} className="border-t border-slate-50"><td className="py-1.5">{l.accountCode} {l.accountName}</td><td>{l.description}</td>
                <td className="text-xs text-slate-400">{l.vatCode !== 'NO_VAT' && l.vatCode?.toLowerCase()}</td>
                <td className="text-right">{l.debit > 0 && <Money value={l.debit} />}</td><td className="text-right">{l.credit > 0 && <Money value={l.credit} />}</td></tr>))}</tbody>
          </table>
          {canPost && (viewing.source === 'MANUAL' || viewing.source === 'DEPRECIATION') && (
            <div className="flex justify-end gap-2">
              {viewing.status === 'DRAFT' && <>
                <button className="btn-outline text-red-600" onClick={() => act.mutate({ id: viewing.id, what: 'delete' })}>Delete</button>
                <button className="btn-outline" onClick={() => { setEditing(viewing); setViewing(null) }}>Edit</button>
                <button className="btn-primary" onClick={() => act.mutate({ id: viewing.id, what: 'post' })}>Post</button>
              </>}
              {viewing.status === 'POSTED' && <button className="btn-outline text-red-600" onClick={() => act.mutate({ id: viewing.id, what: 'void' })}>Void</button>}
            </div>
          )}
          {viewing.source !== 'MANUAL' && viewing.source !== 'DEPRECIATION' && <p className="text-xs text-slate-400">Posted by {viewing.source.replace(/_/g, ' ').toLowerCase()} — change it there.</p>}
        </Modal>
      )}
      {depreciating && <DepreciationDialog onClose={() => setDepreciating(false)} />}
      {editing && <JournalEditor journal={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function lastMonthEnd(): string {
  const d = new Date(); d.setDate(0)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function monthEndOf(month: string): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m, 0)
  return `${y}-${String(m).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** PostDepreciation: preview the month's register depreciation, then post it. */
function DepreciationDialog({ onClose }: { onClose: () => void }) {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const [month, setMonth] = useState(lastMonthEnd().slice(0, 7))
  const monthEnd = month ? monthEndOf(month) : ''
  const { data: p, isLoading, error } = useQuery({
    queryKey: ['depreciation', companyId, monthEnd], enabled: !!monthEnd,
    queryFn: async () => (await api.get<ApiResponse<Depreciation>>(`${base}/ledger/depreciation`, { params: { monthEnd } })).data.data,
  })
  const post = useMutation({
    mutationFn: () => api.post(`${base}/ledger/depreciation`, null, { params: { monthEnd } }),
    onSuccess: () => { toast.success('Depreciation posted'); qc.invalidateQueries({ queryKey: ['journals', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal title="Post depreciation" onClose={onClose}>
      <Field label="Month"><input type="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
      {isLoading ? <Loading /> : error ? <p className="text-sm text-red-600">{extractErrorMessage(error)}</p> : p && (
        <div className="text-sm space-y-1">
          <div className="flex justify-between"><span className="text-slate-500">Register depreciation for the year ending {p.taxYear}</span><Money value={p.annualDepreciation} /></div>
          <div className="flex justify-between"><span className="text-slate-500">Due by {fmtDate(p.monthEnd)}</span><Money value={p.dueToDate} /></div>
          <div className="flex justify-between"><span className="text-slate-500">Already posted this year</span><Money value={p.alreadyPosted} /></div>
          <div className="flex justify-between font-semibold border-t border-slate-100 pt-1"><span>To post on {fmtDate(p.monthEnd)}</span><Money value={p.amount} /></div>
          <p className="text-xs text-slate-400">Debit Depreciation, credit Accumulated Depreciation. Wear-and-tear for tax stays on the company tax return.</p>
          {p.note && <p className="text-xs text-amber-700">{p.note}</p>}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button className="btn-outline" onClick={onClose}>Cancel</button>
        <button className="btn-primary" disabled={!p || p.amount <= 0 || post.isPending} onClick={() => post.mutate()}>Post</button>
      </div>
    </Modal>
  )
}

interface Row { accountId: string; description: string; debit: string; credit: string; tracking: number[] }
const blank = (): Row => ({ accountId: '', description: '', debit: '', credit: '', tracking: [] })

function JournalEditor({ journal, onClose }: { journal?: Journal; onClose: () => void }) {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const { data: accounts = [] } = useAccounts(companyId)
  const { data: trackingCategories = [] } = useTracking(companyId)
  const [date, setDate] = useState(journal?.date ?? today())
  const [narration, setNarration] = useState(journal?.narration ?? '')
  const [rows, setRows] = useState<Row[]>(journal?.lines.map((l) => ({ accountId: String(l.accountId), description: l.description ?? '',
    debit: l.debit ? String(l.debit) : '', credit: l.credit ? String(l.credit) : '', tracking: l.trackingOptionIds ?? [] })) ?? [blank(), blank()])
  const debits = rows.reduce((s, r) => s + (Number(r.debit) || 0), 0)
  const credits = rows.reduce((s, r) => s + (Number(r.credit) || 0), 0)
  const set = (i: number, p: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))
  const save = useMutation({
    mutationFn: () => {
      const body = { date, narration, lines: rows.map((r) => ({ accountId: Number(r.accountId), description: r.description || undefined,
        debit: Number(r.debit) || 0, credit: Number(r.credit) || 0, trackingOptionIds: r.tracking.length ? r.tracking : undefined })) }
      return journal ? api.put(`${base}/ledger/journals/${journal.id}`, body) : api.post(`${base}/ledger/journals`, body)
    },
    onSuccess: () => { toast.success('Draft saved — post it to update the books'); qc.invalidateQueries({ queryKey: ['journals', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal wide title={journal ? 'Edit journal' : 'New manual journal'} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
          <div className="sm:col-span-2"><Field label="Narration"><input className="input" value={narration} onChange={(e) => setNarration(e.target.value)} required /></Field></div>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-400"><tr><th>Account</th><th>Description</th><th className="w-28">Debit</th><th className="w-28">Credit</th><th /></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={i}>
              <td className="pr-2 py-1"><select className="input py-1.5" value={r.accountId} onChange={(e) => set(i, { accountId: e.target.value })} required>
                <option value="">Choose…</option>{accounts.filter((a) => a.status === 'ACTIVE').map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select>
                {trackingCategories.length > 0 && <div className="mt-1"><TrackingPicker categories={trackingCategories} value={r.tracking} onChange={(t) => set(i, { tracking: t })} /></div>}</td>
              <td className="pr-2 py-1"><input className="input py-1.5" value={r.description} onChange={(e) => set(i, { description: e.target.value })} /></td>
              <td className="pr-2 py-1"><input className="input py-1.5" inputMode="decimal" value={r.debit} onChange={(e) => set(i, { debit: e.target.value, credit: e.target.value ? '' : r.credit })} /></td>
              <td className="pr-2 py-1"><input className="input py-1.5" inputMode="decimal" value={r.credit} onChange={(e) => set(i, { credit: e.target.value, debit: e.target.value ? '' : r.debit })} /></td>
              <td><button type="button" className="btn-ghost px-2" disabled={rows.length <= 2} aria-label="Remove line" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 size={15} /></button></td>
            </tr>))}</tbody>
        </table>
        <div className="flex justify-between text-sm">
          <button type="button" className="btn-ghost" onClick={() => setRows([...rows, blank()])}><Plus size={14} className="inline mr-1" />Add line</button>
          <span className={Math.abs(debits - credits) < 0.005 ? 'text-teal-dark' : 'text-red-600'}>
            Debits <Money value={debits} /> · Credits <Money value={credits} />{Math.abs(debits - credits) >= 0.005 && ' · out of balance'}</span>
        </div>
        <div className="flex justify-end gap-2"><button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>Save draft</button></div>
      </form>
    </Modal>
  )
}
