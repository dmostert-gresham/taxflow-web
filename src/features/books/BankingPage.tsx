import { useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Upload, Sparkles, BookMarked } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { BankAccount, StatementLine, MatchCandidate, Invoice } from './types'
import { VAT_CODES } from './types'
import { useBooks } from './context'
import { useAccounts, useBooksSettings } from './useBooks'
import { Money, Loading, Empty, StatusBadge, Tabs, Modal, Field, fmtDate } from './ui'

export default function BankingPage() {
  const { companyId, base, canPost } = useBooks()
  const [selected, setSelected] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const { data: banks = [], isLoading } = useQuery({
    queryKey: ['bank-accounts', companyId],
    queryFn: async () => (await api.get<ApiResponse<BankAccount[]>>(`${base}/banking/accounts`)).data.data,
  })
  const bank = banks.find((b) => b.id === selected) ?? banks[0]

  if (isLoading) return <Loading />
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        {banks.map((b) => (
          <button key={b.id} onClick={() => setSelected(b.id)}
                  className={`card p-4 text-left min-w-56 ${bank?.id === b.id ? 'ring-2 ring-blue/40' : ''}`}>
            <div className="font-medium text-navy">{b.bankName} {b.accountNumberMasked}</div>
            <div className="text-xs text-slate-400">{b.ledgerAccountCode} {b.ledgerAccountName}</div>
            <div className="text-sm mt-2">In the books <Money value={b.ledgerBalance} /></div>
            {b.unreconciledCount > 0 && <div className="text-xs text-orange-600">{b.unreconciledCount} to reconcile</div>}
          </button>
        ))}
        {canPost && <button className="card p-4 min-w-40 text-slate-500 hover:text-navy" onClick={() => setAdding(true)}><Plus size={16} className="inline mr-1" />Add bank account</button>}
      </div>
      {!bank ? <Empty title="Add your business bank account to start reconciling" /> : <Reconcile bank={bank} />}
      {adding && <AddBankAccount onClose={() => setAdding(false)} />}
    </div>
  )
}

function AddBankAccount({ onClose }: { onClose: () => void }) {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const { data: accounts = [] } = useAccounts(companyId)
  const [f, setF] = useState({ ledgerAccountId: '', bankName: 'FNB', accountNumber: '', accountHolder: '', branchCode: '' })
  const save = useMutation({
    mutationFn: () => api.post(`${base}/banking/accounts`, { ...f, ledgerAccountId: Number(f.ledgerAccountId),
      accountHolder: f.accountHolder || undefined, branchCode: f.branchCode || undefined }),
    onSuccess: () => { toast.success('Bank account added'); qc.invalidateQueries({ queryKey: ['bank-accounts', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal title="Add bank account" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <Field label="Ledger account" hint="Usually 090 Business Bank Account">
          <select className="input" value={f.ledgerAccountId} onChange={(e) => setF({ ...f, ledgerAccountId: e.target.value })} required>
            <option value="">Choose…</option>
            {accounts.filter((a) => a.type === 'ASSET' && !a.systemRole && a.status === 'ACTIVE').map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Bank">
            <select className="input" value={f.bankName} onChange={(e) => setF({ ...f, bankName: e.target.value })}>
              {['FNB', 'BANK_WINDHOEK', 'STANDARD_BANK', 'NEDBANK', 'LETSHEGO', 'BANK_BIC'].map((b) => <option key={b} value={b}>{b.replace('_', ' ')}</option>)}
            </select>
          </Field>
          <Field label="Account number"><input className="input" value={f.accountNumber} onChange={(e) => setF({ ...f, accountNumber: e.target.value })} required /></Field>
          <Field label="Account holder" hint="Shown to customers if invoices ask for EFT"><input className="input" value={f.accountHolder} onChange={(e) => setF({ ...f, accountHolder: e.target.value })} /></Field>
          <Field label="Branch code"><input className="input" value={f.branchCode} onChange={(e) => setF({ ...f, branchCode: e.target.value })} /></Field>
        </div>
        <div className="flex justify-end gap-2"><button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>Add</button></div>
      </form>
    </Modal>
  )
}

function Reconcile({ bank }: { bank: BankAccount }) {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const [status, setStatus] = useState<'UNRECONCILED' | 'RECONCILED'>('UNRECONCILED')
  const [working, setWorking] = useState<StatementLine | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const { data: lines = [], isLoading } = useQuery({
    queryKey: ['statement-lines', bank.id, status],
    queryFn: async () => (await api.get<ApiResponse<StatementLine[]>>(`${base}/banking/accounts/${bank.id}/lines`, { params: { status } })).data.data,
  })
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['statement-lines', bank.id] })
    qc.invalidateQueries({ queryKey: ['bank-accounts', companyId] })
  }
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return api.post<ApiResponse<unknown>>(`${base}/banking/accounts/${bank.id}/statements`, form,
        { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120_000 })
    },
    onSuccess: (r) => { toast.success(r.data.message ?? 'Imported'); refresh() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const unreconcile = useMutation({
    mutationFn: (id: number) => api.post(`${base}/banking/lines/${id}/unreconcile`),
    onSuccess: () => { toast.success('Unreconciled'); refresh() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={status} onChange={setStatus} tabs={[{ id: 'UNRECONCILED', label: 'To reconcile', count: bank.unreconciledCount }, { id: 'RECONCILED', label: 'Reconciled' }]} />
        {canPost && <>
          <input ref={fileRef} type="file" accept=".csv" className="hidden"
                 onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = '' }} />
          <button className="btn-outline" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
            <Upload size={15} className="inline mr-1" />{upload.isPending ? 'Importing…' : 'Import statement (CSV)'}</button>
        </>}
      </div>
      {isLoading ? <Loading /> : lines.length === 0 ? <Empty title={status === 'UNRECONCILED' ? 'All caught up' : 'Nothing reconciled yet'}>
        {status === 'UNRECONCILED' && 'Import an FNB or Bank Windhoek CSV statement to bring in new lines.'}</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100">
              <tr><th className="p-3">Date</th><th className="p-3">Description</th><th className="p-3 text-right">Spent</th><th className="p-3 text-right">Received</th>
                <th className="p-3">{status === 'UNRECONCILED' ? 'Suggestion' : 'Status'}</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-b border-slate-50">
                  <td className="p-3 whitespace-nowrap">{fmtDate(l.date)}</td>
                  <td className="p-3">{l.description}{l.reference && <div className="text-xs text-slate-400">{l.reference}</div>}</td>
                  <td className="p-3 text-right">{l.amount < 0 && <Money value={-l.amount} />}</td>
                  <td className="p-3 text-right">{l.amount > 0 && <Money value={l.amount} />}</td>
                  <td className="p-3">{status === 'RECONCILED' ? <StatusBadge status={l.status} /> : l.suggestedAccountId && (
                    <span className="text-xs">{l.suggestionSource === 'RULE' ? <BookMarked size={12} className="inline mr-1 text-teal" /> : <Sparkles size={12} className="inline mr-1 text-blue" />}
                      {l.suggestedAccountCode} {l.suggestedAccountName}</span>)}</td>
                  <td className="p-3 text-right">
                    {canPost && (status === 'UNRECONCILED'
                      ? <button className="btn-primary py-1 text-xs" onClick={() => setWorking(l)}>Reconcile</button>
                      : <button className="btn-ghost text-xs" onClick={() => unreconcile.mutate(l.id)}>Unreconcile</button>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {working && <ReconcileLine line={working} bank={bank} onClose={() => setWorking(null)} onDone={() => { setWorking(null); refresh() }} />}
    </div>
  )
}

type Mode = 'create' | 'invoice' | 'match' | 'transfer'

function ReconcileLine({ line, bank, onClose, onDone }: { line: StatementLine; bank: BankAccount; onClose: () => void; onDone: () => void }) {
  const { companyId, base } = useBooks()
  const { data: accounts = [] } = useAccounts(companyId)
  const { data: settings } = useBooksSettings(companyId)
  const [mode, setMode] = useState<Mode>('invoice')
  const [accountId, setAccountId] = useState(line.suggestedAccountId ? String(line.suggestedAccountId) : '')
  const [vatCode, setVatCode] = useState(line.suggestedVatCode ?? '')
  const [description, setDescription] = useState('')
  const [remember, setRemember] = useState(false)
  const { data: invoices = [] } = useQuery({
    queryKey: ['line-invoices', line.id], enabled: mode === 'invoice',
    queryFn: async () => (await api.get<ApiResponse<Invoice[]>>(`${base}/banking/lines/${line.id}/invoices`)).data.data,
  })
  const { data: matches = [] } = useQuery({
    queryKey: ['line-matches', line.id], enabled: mode === 'match',
    queryFn: async () => (await api.get<ApiResponse<MatchCandidate[]>>(`${base}/banking/lines/${line.id}/matches`)).data.data,
  })
  const { data: banks = [] } = useQuery({
    queryKey: ['bank-accounts', companyId], enabled: mode === 'transfer',
    queryFn: async () => (await api.get<ApiResponse<BankAccount[]>>(`${base}/banking/accounts`)).data.data,
  })
  const go = useMutation({
    mutationFn: ({ path, body }: { path: string; body: object }) => api.post(`${base}/banking/lines/${line.id}/${path}`, body),
    onSuccess: () => { toast.success('Reconciled'); onDone() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const usable = accounts.filter((a) => a.status === 'ACTIVE' && !a.systemRole && a.id !== bank.ledgerAccountId)

  return (
    <Modal wide title="Reconcile" onClose={onClose}>
      <div className="flex justify-between text-sm bg-slate-50 rounded-lg p-3">
        <span>{fmtDate(line.date)} · {line.description}</span>
        <Money value={line.amount} className="font-semibold" />
      </div>
      <Tabs value={mode} onChange={setMode} tabs={[
        { id: 'invoice' as Mode, label: line.amount > 0 ? 'Customer payment' : 'Pays a bill' },
        { id: 'create', label: line.amount < 0 ? 'Spend money' : 'Receive money' },
        { id: 'match', label: 'Match existing entry' }, { id: 'transfer', label: 'Transfer' }]} />
      {mode === 'create' && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); go.mutate({ path: 'create', body: { accountId: Number(accountId), vatCode: vatCode || undefined, description: description || undefined, remember } }) }}>
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Account">
              <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
                <option value="">Choose…</option>
                {usable.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}
              </select>
            </Field>
            {settings?.vatRegistered && (
              <Field label="VAT" hint="Amount includes VAT">
                <select className="input" value={vatCode} onChange={(e) => setVatCode(e.target.value)}>
                  <option value="">Account default</option>
                  {VAT_CODES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ').toLowerCase()}</option>)}
                </select>
              </Field>
            )}
            <Field label="Description (optional)"><input className="input" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Remember this for future lines with the same description</label>
          <div className="flex justify-end"><button className="btn-primary" disabled={go.isPending}>Reconcile</button></div>
        </form>
      )}
      {mode === 'invoice' && (invoices.length === 0 ? <Empty title={`No open ${line.amount > 0 ? 'invoices' : 'bills'} for this amount or less`} /> : (
        <div className="space-y-1">
          {invoices.map((i) => (
            <div key={i.id} className="flex items-center justify-between border-b border-slate-50 py-2 text-sm">
              <span><strong>{i.number}</strong> · {i.contactName} · due {fmtDate(i.dueDate)}</span>
              <span className="flex items-center gap-3"><Money value={i.amountDue} />
                <button className="btn-primary py-1 text-xs" disabled={go.isPending} onClick={() => go.mutate({ path: 'invoice', body: { invoiceId: i.id } })}>
                  {i.kind === 'CREDIT_NOTE' ? 'Refund of this' : 'Pays this'}</button></span>
            </div>
          ))}
        </div>
      ))}
      {mode === 'match' && (matches.length === 0 ? <Empty title="No posted entries for this exact amount" /> : (
        <div className="space-y-1">
          {matches.map((m) => (
            <div key={m.journalId} className="flex items-center justify-between border-b border-slate-50 py-2 text-sm">
              <span>{fmtDate(m.date)} · {m.narration} <span className="text-slate-400">({m.source.toLowerCase()})</span></span>
              <button className="btn-primary py-1 text-xs" disabled={go.isPending} onClick={() => go.mutate({ path: 'match', body: { journalId: m.journalId } })}>Match</button>
            </div>
          ))}
        </div>
      ))}
      {mode === 'transfer' && (
        <div className="space-y-1">
          {banks.filter((b) => b.id !== bank.id).length === 0 ? <Empty title="Add another bank account to record transfers" /> :
            banks.filter((b) => b.id !== bank.id).map((b) => (
              <div key={b.id} className="flex items-center justify-between border-b border-slate-50 py-2 text-sm">
                <span>{line.amount < 0 ? 'To' : 'From'} {b.bankName} {b.accountNumberMasked}</span>
                <button className="btn-primary py-1 text-xs" disabled={go.isPending} onClick={() => go.mutate({ path: 'transfer', body: { otherBankAccountId: b.id } })}>Transfer</button>
              </div>
            ))}
        </div>
      )}
    </Modal>
  )
}
