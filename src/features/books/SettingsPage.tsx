import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { BankAccount, Member } from './types'
import { useBooks } from './context'
import { useBooksSettings } from './useBooks'
import { Loading, StatusBadge, Field, fmtDate } from './ui'
import XeroMigrationCard from './XeroMigrationCard'
import TrackingCard from './TrackingCard'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export default function SettingsPage() {
  const { canAdmin } = useBooks()
  return (
    <div className="grid lg:grid-cols-2 gap-6 items-start">
      <BooksSettingsCard />
      {canAdmin && <MembersCard />}
      {canAdmin && <TrackingCard />}
      {canAdmin && <XeroMigrationCard />}
    </div>
  )
}

function BooksSettingsCard() {
  const { companyId, base, canAdmin } = useBooks()
  const qc = useQueryClient()
  const { data: s } = useBooksSettings(companyId)
  const { data: banks = [] } = useQuery({
    queryKey: ['bank-accounts', companyId],
    queryFn: async () => (await api.get<ApiResponse<BankAccount[]>>(`${base}/banking/accounts`)).data.data,
  })
  const [f, setF] = useState({ financialYearEndMonth: 2, lockDate: '', vatRegistered: false, vatNumber: '',
    invoiceRemindersEnabled: false, invoicePaymentAccountId: '', taxProfitSource: 'BANK_STATEMENT', autoDepreciation: false, vetLevyLiable: false })
  useEffect(() => {
    if (s) setF({ financialYearEndMonth: s.financialYearEndMonth, lockDate: s.lockDate ?? '', vatRegistered: s.vatRegistered,
      vatNumber: s.vatNumber ?? '', invoiceRemindersEnabled: s.invoiceRemindersEnabled,
      invoicePaymentAccountId: s.invoicePaymentAccountId ? String(s.invoicePaymentAccountId) : '', taxProfitSource: s.taxProfitSource, autoDepreciation: s.autoDepreciation, vetLevyLiable: s.vetLevyLiable })
  }, [s])
  const save = useMutation({
    mutationFn: () => api.put(`${base}/ledger/settings`, { ...f, lockDate: f.lockDate || null,
      invoicePaymentAccountId: f.invoicePaymentAccountId ? Number(f.invoicePaymentAccountId) : 0 }),
    onSuccess: () => { toast.success('Settings saved'); qc.invalidateQueries({ queryKey: ['books-settings', companyId] }) },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  if (!s) return <Loading />
  const ro = !canAdmin
  return (
    <form className="card p-6 space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
      <h2 className="font-semibold text-navy">Books settings</h2>
      <fieldset disabled={ro} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Financial year ends in"><select className="input" value={f.financialYearEndMonth} onChange={(e) => setF({ ...f, financialYearEndMonth: Number(e.target.value) })}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></Field>
          <Field label="Lock date" hint="Nothing on or before this date can be changed"><input type="date" className="input" value={f.lockDate} onChange={(e) => setF({ ...f, lockDate: e.target.value })} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.vatRegistered} onChange={(e) => setF({ ...f, vatRegistered: e.target.checked })} />VAT registered</label>
        {f.vatRegistered && <Field label="VAT number" hint="Printed on tax invoices"><input className="input" value={f.vatNumber} onChange={(e) => setF({ ...f, vatNumber: e.target.value })} /></Field>}
        <Field label="Ask customers to pay into" hint="EFT details are printed on invoices, statements and emails, with the invoice number as reference">
          <select className="input" value={f.invoicePaymentAccountId} onChange={(e) => setF({ ...f, invoicePaymentAccountId: e.target.value })}>
            <option value="">Don't show bank details</option>
            {banks.map((b) => <option key={b.id} value={b.id} disabled={!b.accountHolder}>{b.bankName} {b.accountNumberMasked}{!b.accountHolder && ' (add account holder first)'}</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.invoiceRemindersEnabled} onChange={(e) => setF({ ...f, invoiceRemindersEnabled: e.target.checked })} />
          Email customers a reminder 7 days after an invoice is overdue</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.autoDepreciation} onChange={(e) => setF({ ...f, autoDepreciation: e.target.checked })} />
          Post depreciation from the fixed-asset register automatically at each month end</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.vetLevyLiable} onChange={(e) => setF({ ...f, vetLevyLiable: e.target.checked })} />
          Registered for the VET levy (pay runs charge it)</label>
        <Field label="Company tax return takes its profit from" hint="Switch to the books once you keep your accounts here">
          <select className="input" value={f.taxProfitSource} onChange={(e) => setF({ ...f, taxProfitSource: e.target.value })}>
            <option value="LEDGER">These books</option><option value="BANK_STATEMENT">Bank statement categorisation (entered on the return)</option>
            <option value="TRIAL_BALANCE_IMPORT">Imported trial balance (entered on the return)</option>
          </select>
        </Field>
      </fieldset>
      {canAdmin ? <div className="flex justify-end"><button className="btn-primary" disabled={save.isPending}>Save</button></div>
        : <p className="text-xs text-slate-400">Only the owner or an admin can change settings.</p>}
    </form>
  )
}

const ROLES = ['ADMIN', 'STANDARD', 'READ_ONLY', 'ADVISER', 'OWNER']
const ROLE_HELP: Record<string, string> = {
  ADMIN: 'everything, including settings and members', STANDARD: 'day-to-day bookkeeping',
  READ_ONLY: 'view only', ADVISER: 'your accountant or tax practitioner', OWNER: 'full control',
}

function MembersCard() {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('ADVISER')
  const { data = [], isLoading } = useQuery({
    queryKey: ['members', companyId],
    queryFn: async () => (await api.get<ApiResponse<Member[]>>(`${base}/members`)).data.data,
  })
  const refresh = () => qc.invalidateQueries({ queryKey: ['members', companyId] })
  const invite = useMutation({
    mutationFn: () => api.post(`${base}/members`, { email, role }),
    onSuccess: () => { toast.success('Invitation sent'); setEmail(''); refresh() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const change = useMutation({
    mutationFn: ({ id, newRole }: { id: number; newRole?: string }) =>
      newRole ? api.put(`${base}/members/${id}/role`, { role: newRole }) : api.delete(`${base}/members/${id}`),
    onSuccess: () => { toast.success('Updated'); refresh() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <div className="card p-6 space-y-4">
      <h2 className="font-semibold text-navy">People with access</h2>
      {isLoading ? <Loading /> : (
        <div className="space-y-2 text-sm">
          {data.filter((m) => m.status !== 'REMOVED').map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-50 pb-2">
              <div><div className="font-medium">{m.fullName ?? m.email}</div>
                <div className="text-xs text-slate-400">{m.email}{m.joinedAt && <> · joined {fmtDate(m.joinedAt.slice(0, 10))}</>}</div></div>
              <div className="flex items-center gap-2">
                {m.status === 'INVITED' && <StatusBadge status="INVITED" />}
                <select className="input py-1 w-36" value={m.role} onChange={(e) => change.mutate({ id: m.id, newRole: e.target.value })}>
                  {ROLES.map((r) => <option key={r} value={r}>{r.toLowerCase().replace('_', ' ')}</option>)}</select>
                <button className="btn-ghost text-xs text-red-600" onClick={() => { if (confirm(`Remove ${m.email}?`)) change.mutate({ id: m.id }) }}>Remove</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); invite.mutate() }}>
        <div className="flex gap-2">
          <input type="email" className="input" placeholder="Email of an existing TaxFuse user" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <select className="input w-40" value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.filter((r) => r !== 'OWNER').map((r) => <option key={r} value={r}>{r.toLowerCase().replace('_', ' ')}</option>)}</select>
          <button className="btn-primary whitespace-nowrap" disabled={invite.isPending}>Invite</button>
        </div>
        <p className="text-xs text-slate-400">{role.toLowerCase().replace('_', ' ')}: {ROLE_HELP[role]}. They accept the invitation from their own Books page.</p>
      </form>
    </div>
  )
}
