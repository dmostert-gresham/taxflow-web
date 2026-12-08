import { useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { FileDown, Plus, Send, Camera, Paperclip } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { Contact, Invoice, Quote, Repeating, BankAccount, CaptureResponse } from './types'
import { useBooks } from './context'
import { useAccounts, useBooksSettings, downloadFile, today, useTracking, useItems, useProjects } from './useBooks'
import { Money, Loading, Empty, StatusBadge, Tabs, Modal, Field, fmtDate } from './ui'
import { LineEditor, blankLine, toLineRequests, fromSalesLines, type EditLine } from './LineEditor'

type Tab = 'invoices' | 'quotes' | 'repeating'

export default function SalesPage() {
  const [tab, setTab] = useState<Tab>('invoices')
  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'invoices', label: 'Invoices & credit notes' }, { id: 'quotes', label: 'Quotes' },
        { id: 'repeating', label: 'Repeating' }]} />
      {tab === 'invoices' && <Invoices />}
      {tab === 'quotes' && <Quotes />}
      {tab === 'repeating' && <RepeatingList />}
    </div>
  )
}

function useContacts(companyId: number) {
  return useQuery({
    queryKey: ['contacts', companyId],
    queryFn: async () => (await api.get<ApiResponse<Contact[]>>(`/companies/${companyId}/contacts`)).data.data,
  })
}

// ── Invoices ────────────────────────────────────────────────────────────────

const INVOICE_FILTERS = [
  { id: '', label: 'All' }, { id: 'DRAFT', label: 'Draft' },
  { id: 'AWAITING_PAYMENT', label: 'Awaiting payment' }, { id: 'PAID', label: 'Paid' },
]

export interface DocMode { path: 'invoices' | 'bills'; purchases: boolean; party: string; doc: string; plural: string }
export const SALES: DocMode = { path: 'invoices', purchases: false, party: 'Customer', doc: 'invoice', plural: 'invoices' }
export const BILLS: DocMode = { path: 'bills', purchases: true, party: 'Supplier', doc: 'bill', plural: 'bills' }

export function Invoices({ mode = SALES }: { mode?: DocMode }) {
  const { companyId, base, canPost } = useBooks()
  const [status, setStatus] = useState('')
  const [editing, setEditing] = useState<Invoice | 'new-invoice' | 'new-credit' | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const [captured, setCaptured] = useState<CaptureResponse | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const capture = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return (await api.post<ApiResponse<CaptureResponse>>(`${base}/bills/capture`, form,
        { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180_000 })).data.data
    },
    onSuccess: (r) => { setCaptured(r); setEditing('new-invoice') },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const { data = [], isLoading } = useQuery({
    queryKey: [mode.path, companyId, status],
    queryFn: async () => (await api.get<ApiResponse<Invoice[]>>(`${base}/${mode.path}`, { params: status ? { status } : {} })).data.data,
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          {INVOICE_FILTERS.map((f) => (
            <button key={f.id} className={status === f.id ? 'btn-primary py-1.5' : 'btn-outline py-1.5'}
                    onClick={() => setStatus(f.id)}>{f.label}</button>
          ))}
        </div>
        {canPost && (
          <div className="flex gap-2">
            {mode.purchases && <>
              <input ref={fileRef} type="file" accept="application/pdf,image/png,image/jpeg" className="hidden"
                     onChange={(e) => { const f = e.target.files?.[0]; if (f) capture.mutate(f); e.target.value = '' }} />
              <button className="btn-outline" disabled={capture.isPending} onClick={() => fileRef.current?.click()}>
                <Camera size={15} className="inline mr-1" />{capture.isPending ? 'Reading receipt…' : 'Capture receipt'}</button>
            </>}
            <button className="btn-outline" onClick={() => setEditing('new-credit')}>New {mode.purchases && 'supplier '}credit note</button>
            <button className="btn-primary" onClick={() => setEditing('new-invoice')}><Plus size={15} className="inline mr-1" />New {mode.doc}</button>
          </div>
        )}
      </div>
      {isLoading ? <Loading /> : data.length === 0 ? <Empty title={`No ${mode.plural} yet`} /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100">
              <tr><th className="p-3">{mode.purchases ? 'Reference' : 'Number'}</th><th className="p-3">{mode.party}</th><th className="p-3">Date</th>
                <th className="p-3">Due</th><th className="p-3 text-right">Total</th><th className="p-3 text-right">Due now</th><th className="p-3">Status</th></tr>
            </thead>
            <tbody>
              {data.map((i) => (
                <tr key={i.id} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => setOpenId(i.id)}>
                  <td className="p-3 font-medium">{i.number}{i.kind === 'CREDIT_NOTE' && <span className="ml-2 badge-blue">credit</span>}</td>
                  <td className="p-3">{i.contactName}</td><td className="p-3">{fmtDate(i.issueDate)}</td>
                  <td className="p-3">{i.kind === 'INVOICE' && fmtDate(i.dueDate)}</td>
                  <td className="p-3 text-right"><Money value={i.total} currency={i.currency} /></td>
                  <td className="p-3 text-right"><Money value={i.status === 'DRAFT' ? i.total : i.amountDue} currency={i.currency} /></td>
                  <td className="p-3"><StatusBadge status={i.overdue ? 'VOIDED' : i.status} label={i.overdue ? 'overdue' : undefined} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <InvoiceEditor mode={mode} invoice={typeof editing === 'object' ? editing : undefined}
                       captured={editing === 'new-invoice' ? captured ?? undefined : undefined}
                       kind={editing === 'new-credit' ? 'CREDIT_NOTE' : 'INVOICE'} onClose={() => { setEditing(null); setCaptured(null) }}
                       onSaved={(id) => { setEditing(null); setCaptured(null); setOpenId(id) }} />
      )}
      {openId != null && !editing && (
        <InvoiceDetail mode={mode} id={openId} onClose={() => setOpenId(null)} onEdit={(inv) => setEditing(inv)} />
      )}
    </div>
  )
}

function InvoiceEditor({ mode, invoice, captured, kind, onClose, onSaved }: {
  mode: DocMode; invoice?: Invoice; captured?: CaptureResponse; kind: 'INVOICE' | 'CREDIT_NOTE'
  onClose: () => void; onSaved: (id: number) => void
}) {
  const sug = captured?.suggestion
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const { data: contacts = [] } = useContacts(companyId)
  const { data: accounts = [] } = useAccounts(companyId)
  const { data: settings } = useBooksSettings(companyId)
  const { data: trackingCategories = [] } = useTracking(companyId)
  const { data: itemList = [] } = useItems(companyId)
  const { data: projectList = [] } = useProjects(companyId)
  const [contactId, setContactId] = useState(invoice ? String(invoice.contactId) : sug?.contactId ? String(sug.contactId) : '')
  const [issueDate, setIssueDate] = useState(invoice?.issueDate ?? sug?.issueDate ?? today())
  const [dueDate, setDueDate] = useState(invoice?.dueDate ?? sug?.dueDate ?? '')
  const [reference, setReference] = useState(invoice?.reference ?? '')
  const [number, setNumber] = useState(mode.purchases ? invoice?.number ?? sug?.number ?? '' : '')
  const [currency, setCurrency] = useState(invoice?.currency ?? 'NAD')
  const [exchangeRate, setExchangeRate] = useState(invoice?.exchangeRate && invoice.currency !== 'NAD' ? String(invoice.exchangeRate) : '')
  const foreign = currency.trim().toUpperCase() !== 'NAD'
  const [lines, setLines] = useState<EditLine[]>(fromSalesLines(invoice?.lines ?? sug?.lines.map((l) => ({ ...l, accountId: l.accountId ?? 0 }))))
  const docKind = invoice?.kind ?? kind
  const save = useMutation({
    mutationFn: async () => {
      const body = { contactId: Number(contactId), kind: docKind, number: number || undefined, issueDate,
        dueDate: dueDate || undefined, reference: reference || undefined, lines: toLineRequests(lines),
        attachmentId: captured?.attachmentId, currency: currency.trim().toUpperCase() || undefined,
        exchangeRate: foreign && exchangeRate ? Number(exchangeRate) : undefined }
      const res = invoice ? await api.put<ApiResponse<Invoice>>(`${base}/${mode.path}/${invoice.id}`, body)
        : await api.post<ApiResponse<Invoice>>(`${base}/${mode.path}`, body)
      return res.data.data
    },
    onSuccess: (inv) => { toast.success('Draft saved'); qc.invalidateQueries({ queryKey: [mode.path, companyId] }); onSaved(inv.id) },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal wide title={invoice ? `Edit ${invoice.number}` : docKind === 'CREDIT_NOTE' ? 'New credit note' : `New ${mode.doc}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        {captured && (
          <div className="rounded-lg bg-blue-50 text-sm p-3 space-y-1">
            <div className="flex justify-between gap-2">
              <span className="font-medium text-navy">{captured.read ? 'Read from your receipt — check everything before saving.' : 'Receipt attached.'}</span>
              <button type="button" className="btn-ghost py-0 text-xs" onClick={() => downloadFile(`${base}/bills/attachments/${captured.attachmentId}`, 'receipt', true)}>View receipt</button>
            </div>
            {captured.warnings.map((w) => <div key={w} className="text-orange-700">• {w}</div>)}
          </div>
        )}
        <div className="grid sm:grid-cols-4 gap-3">
          <Field label={mode.party}>
            <select className="input" value={contactId} onChange={(e) => setContactId(e.target.value)} required>
              <option value="">Choose…</option>
              {contacts.filter((c) => (mode.purchases ? c.supplier : c.customer) && c.status === 'ACTIVE').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          {mode.purchases && <Field label="Supplier's reference" hint="Their invoice number"><input className="input" value={number} onChange={(e) => setNumber(e.target.value)} /></Field>}
          <Field label="Date"><input type="date" className="input" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required /></Field>
          {docKind === 'INVOICE' && <Field label="Due date" hint={`Blank: the ${mode.party.toLowerCase()}'s terms`}><input type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>}
          <Field label="Reference"><input className="input" value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
          <Field label="Currency" hint="ISO code, e.g. USD">
            <input className="input uppercase" maxLength={3} pattern="[A-Za-z]{3}" value={currency} onChange={(e) => setCurrency(e.target.value)} required />
          </Field>
          {foreign && <Field label={`N$ per 1 ${currency.toUpperCase()}`} hint="Rate on the document date">
            <input className="input" inputMode="decimal" value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} required />
          </Field>}
        </div>
        {foreign && <p className="text-xs text-slate-500">Prices below are in {currency.toUpperCase()}. The ledger books them in N$ at this rate; any difference when it is paid goes to Realised Currency Gains.</p>}
        <LineEditor lines={lines} onChange={setLines} accounts={accounts} vatRegistered={!!settings?.vatRegistered} purchases={mode.purchases} tracking={trackingCategories} items={itemList} projects={projectList} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save draft'}</button>
        </div>
      </form>
    </Modal>
  )
}

function InvoiceDetail({ mode, id, onClose, onEdit }: { mode: DocMode; id: number; onClose: () => void; onEdit: (i: Invoice) => void }) {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const [action, setAction] = useState<'send' | 'pay' | null>(null)
  const { data: inv, isLoading } = useQuery({
    queryKey: ['invoice', companyId, id],
    queryFn: async () => (await api.get<ApiResponse<Invoice>>(`${base}/${mode.path}/${id}`)).data.data,
  })
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['invoice', companyId, id] })
    qc.invalidateQueries({ queryKey: [mode.path, companyId] })
    qc.invalidateQueries({ queryKey: ['contacts', companyId] })
  }
  const act = useMutation({
    mutationFn: async (what: 'approve' | 'void' | 'delete') => {
      if (what === 'delete') return api.delete(`${base}/${mode.path}/${id}`)
      return api.post(`${base}/${mode.path}/${id}/${what}`)
    },
    onSuccess: (_, what) => {
      toast.success(what === 'approve' ? 'Approved and posted' : what === 'void' ? 'Voided' : 'Draft deleted')
      refresh()
      if (what === 'delete') onClose()
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const removePayment = useMutation({
    mutationFn: (paymentId: number) => api.delete(`${base}/payments/${paymentId}`),
    onSuccess: () => { toast.success('Payment removed'); refresh() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })

  return (
    <Modal wide title={inv ? `${inv.kind === 'CREDIT_NOTE' ? 'Credit note' : mode.purchases ? 'Bill' : 'Invoice'} ${inv.number}` : ''} onClose={onClose}>
      {isLoading || !inv ? <Loading /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div>
              <div className="font-medium text-navy">{inv.contactName}</div>
              <div className="text-slate-500">{fmtDate(inv.issueDate)}{inv.kind === 'INVOICE' && <> · due {fmtDate(inv.dueDate)}</>}
                {inv.reference && <> · {inv.reference}</>}{inv.sentAt && <> · emailed {fmtDate(inv.sentAt.slice(0, 10))}</>}</div>
            </div>
            <StatusBadge status={inv.status} />
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400"><tr><th>Description</th><th>Account</th><th className="text-right">Qty</th><th className="text-right">Price</th><th className="text-right">VAT</th><th className="text-right">Amount</th></tr></thead>
            <tbody>
              {inv.lines?.map((l) => (
                <tr key={l.id} className="border-t border-slate-50">
                  <td className="py-1.5">{l.description}</td><td>{l.accountCode} {l.accountName}</td>
                  <td className="text-right">{l.quantity}</td><td className="text-right"><Money value={l.unitPrice} currency={inv.currency} /></td>
                  <td className="text-right"><Money value={l.vat} currency={inv.currency} /></td><td className="text-right"><Money value={l.net} currency={inv.currency} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-sm text-right space-y-0.5">
            <div>Subtotal <Money value={inv.subtotal} currency={inv.currency} className="ml-4" /></div>
            <div>VAT <Money value={inv.vatTotal} currency={inv.currency} className="ml-4" /></div>
            <div className="font-semibold">Total <Money value={inv.total} currency={inv.currency} className="ml-4" /></div>
            {inv.currency && inv.currency !== 'NAD' && inv.status !== 'DRAFT' && (
              <div className="text-xs text-slate-500">Booked at {inv.exchangeRate} = <Money value={inv.baseTotal} /></div>)}
            {inv.status !== 'DRAFT' && <div>{inv.kind === 'CREDIT_NOTE' ? 'Unused credit' : 'Amount due'} <Money value={inv.amountDue} currency={inv.currency} className="ml-4" /></div>}
          </div>
          {!!inv.payments?.length && (
            <div className="text-sm">
              <div className="label">Payments</div>
              {inv.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-1 border-t border-slate-50">
                  <span>{fmtDate(p.date)} · {p.type === 'BANK' ? 'bank' : `credit note ${p.creditNoteNumber}`}{p.reconciled && ' · reconciled'}</span>
                  <span className="flex items-center gap-2"><Money value={p.amount} currency={inv.currency} />
                    {canPost && !p.reconciled && <button className="btn-ghost text-xs text-red-600" onClick={() => removePayment.mutate(p.id)}>Remove</button>}</span>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2 justify-end border-t border-slate-100 pt-4">
            {inv.attachmentId && <button className="btn-outline" onClick={() => downloadFile(`${base}/bills/attachments/${inv.attachmentId}`, 'receipt', true)}>
              <Paperclip size={15} className="inline mr-1" />Receipt</button>}
            {!mode.purchases && <button className="btn-outline" onClick={() => downloadFile(`${base}/invoices/${id}/pdf`, `${inv.number}.pdf`, true)}>
              <FileDown size={15} className="inline mr-1" />PDF</button>}
            {canPost && inv.status === 'DRAFT' && <>
              <button className="btn-outline text-red-600" onClick={() => act.mutate('delete')} disabled={act.isPending}>Delete</button>
              <button className="btn-outline" onClick={() => onEdit(inv)}>Edit</button>
              <button className="btn-primary" onClick={() => act.mutate('approve')} disabled={act.isPending}>Approve</button>
            </>}
            {canPost && inv.status === 'AWAITING_PAYMENT' && <>
              {inv.amountPaid === 0 && <button className="btn-outline text-red-600" onClick={() => act.mutate('void')} disabled={act.isPending}>Void</button>}
              {inv.kind === 'INVOICE' && <button className="btn-outline" onClick={() => setAction('pay')}>{mode.purchases ? 'Record payment made' : 'Record payment'}</button>}
            </>}
            {canPost && !mode.purchases && (inv.status === 'AWAITING_PAYMENT' || inv.status === 'PAID') &&
              <button className="btn-primary" onClick={() => setAction('send')}><Send size={15} className="inline mr-1" />Email</button>}
          </div>
          {action === 'send' && <SendForm path={`${base}/invoices/${id}/send`} onDone={() => { setAction(null); refresh() }} />}
          {action === 'pay' && <PaymentForm mode={mode} invoice={inv} onDone={() => { setAction(null); refresh() }} />}
        </div>
      )}
    </Modal>
  )
}

export function SendForm({ path, onDone }: { path: string; onDone: () => void }) {
  const [to, setTo] = useState('')
  const [message, setMessage] = useState('')
  const send = useMutation({
    mutationFn: () => api.post<ApiResponse<{ sentTo: string }>>(path, { to: to || undefined, message: message || undefined }),
    onSuccess: (r) => { toast.success(`Sent to ${r.data.data.sentTo}`); onDone() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <form className="card p-4 space-y-3 bg-slate-50" onSubmit={(e) => { e.preventDefault(); send.mutate() }}>
      <Field label="To" hint="Blank: the contact's email address"><input type="email" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      <Field label="Message (optional)"><textarea className="input" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
      <div className="flex justify-end"><button className="btn-primary" disabled={send.isPending}>{send.isPending ? 'Sending…' : 'Send with PDF'}</button></div>
    </form>
  )
}

function PaymentForm({ mode, invoice, onDone }: { mode: DocMode; invoice: Invoice; onDone: () => void }) {
  const { companyId, base } = useBooks()
  const { data: banks = [] } = useQuery({
    queryKey: ['bank-accounts', companyId],
    queryFn: async () => (await api.get<ApiResponse<BankAccount[]>>(`${base}/banking/accounts`)).data.data,
  })
  const [bankAccountId, setBank] = useState('')
  const [amount, setAmount] = useState(String(invoice.amountDue))
  const [date, setDate] = useState(today())
  const foreign = !!invoice.currency && invoice.currency !== 'NAD'
  const [bankAmount, setBankAmount] = useState('')
  const pay = useMutation({
    mutationFn: () => api.post(`${base}/${mode.path}/${invoice.id}/payments`, { bankAccountId: Number(bankAccountId), amount: Number(amount), date,
      bankAmount: foreign ? Number(bankAmount) : undefined }),
    onSuccess: () => { toast.success('Payment recorded'); onDone() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <form className="card p-4 grid sm:grid-cols-4 gap-3 items-end bg-slate-50" onSubmit={(e) => { e.preventDefault(); pay.mutate() }}>
      <Field label={mode.purchases ? 'From bank account' : 'Into bank account'}>
        <select className="input" value={bankAccountId} onChange={(e) => setBank(e.target.value)} required>
          <option value="">Choose…</option>
          {banks.map((b) => <option key={b.id} value={b.id}>{b.bankName} {b.accountNumberMasked}</option>)}
        </select>
      </Field>
      <Field label={foreign ? `Amount (${invoice.currency})` : 'Amount'}><input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required /></Field>
      {foreign && <Field label={mode.purchases ? 'N$ paid from the bank' : 'N$ received in the bank'}>
        <input className="input" inputMode="decimal" value={bankAmount} onChange={(e) => setBankAmount(e.target.value)} required /></Field>}
      <Field label="Date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
      <button className="btn-primary" disabled={pay.isPending}>Record</button>
      <p className="sm:col-span-4 text-xs text-slate-400">Tip: payments are easier to match from Banking once the statement is imported.</p>
    </form>
  )
}

// ── Quotes ──────────────────────────────────────────────────────────────────

function Quotes() {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Quote | 'new' | null>(null)
  const [sending, setSending] = useState<number | null>(null)
  const { data = [], isLoading } = useQuery({
    queryKey: ['quotes', companyId],
    queryFn: async () => (await api.get<ApiResponse<Quote[]>>(`${base}/quotes`)).data.data,
  })
  const act = useMutation({
    mutationFn: ({ id, what }: { id: number; what: 'mark-sent' | 'accept' | 'decline' | 'convert' | 'delete' }) =>
      what === 'delete' ? api.delete(`${base}/quotes/${id}`) : api.post(`${base}/quotes/${id}/${what}`),
    onSuccess: (_, v) => {
      toast.success(v.what === 'convert' ? 'Draft invoice created — find it under Invoices' : 'Updated')
      qc.invalidateQueries({ queryKey: ['quotes', companyId] })
      qc.invalidateQueries({ queryKey: ['invoices', companyId] })
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const editQuote = async (q: Quote) => setEditing((await api.get<ApiResponse<Quote>>(`${base}/quotes/${q.id}`)).data.data)

  return (
    <div className="space-y-3">
      {canPost && <div className="flex justify-end"><button className="btn-primary" onClick={() => setEditing('new')}><Plus size={15} className="inline mr-1" />New quote</button></div>}
      {isLoading ? <Loading /> : data.length === 0 ? <Empty title="No quotes yet" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100">
              <tr><th className="p-3">Number</th><th className="p-3">Customer</th><th className="p-3">Date</th><th className="p-3">Expires</th>
                <th className="p-3 text-right">Total</th><th className="p-3">Status</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {data.map((q) => (
                <tr key={q.id} className="border-b border-slate-50 align-middle">
                  <td className="p-3 font-medium">{q.number}</td><td className="p-3">{q.contactName}</td>
                  <td className="p-3">{fmtDate(q.issueDate)}</td>
                  <td className="p-3">{fmtDate(q.expiryDate)}{q.expired && q.status === 'SENT' && <span className="ml-1 badge-red">expired</span>}</td>
                  <td className="p-3 text-right"><Money value={q.total} /></td><td className="p-3"><StatusBadge status={q.status} /></td>
                  <td className="p-3 text-right whitespace-nowrap space-x-1">
                    <button className="btn-ghost text-xs" onClick={() => downloadFile(`${base}/quotes/${q.id}/pdf`, `${q.number}.pdf`, true)}>PDF</button>
                    {canPost && q.status === 'DRAFT' && <>
                      <button className="btn-ghost text-xs" onClick={() => editQuote(q)}>Edit</button>
                      <button className="btn-ghost text-xs" onClick={() => act.mutate({ id: q.id, what: 'mark-sent' })}>Mark sent</button>
                      <button className="btn-ghost text-xs text-red-600" onClick={() => act.mutate({ id: q.id, what: 'delete' })}>Delete</button>
                    </>}
                    {canPost && (q.status === 'DRAFT' || q.status === 'SENT') && <button className="btn-ghost text-xs" onClick={() => setSending(q.id)}>Email</button>}
                    {canPost && q.status === 'SENT' && <>
                      <button className="btn-ghost text-xs" onClick={() => act.mutate({ id: q.id, what: 'accept' })}>Accepted</button>
                      <button className="btn-ghost text-xs" onClick={() => act.mutate({ id: q.id, what: 'decline' })}>Declined</button>
                    </>}
                    {canPost && q.status === 'ACCEPTED' && <button className="btn-primary py-1 text-xs" onClick={() => act.mutate({ id: q.id, what: 'convert' })}>Create invoice</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <QuoteEditor quote={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {sending != null && (
        <Modal title="Email quote" onClose={() => setSending(null)}>
          <SendForm path={`${base}/quotes/${sending}/send`} onDone={() => { setSending(null); qc.invalidateQueries({ queryKey: ['quotes', companyId] }) }} />
        </Modal>
      )}
    </div>
  )
}

function QuoteEditor({ quote, onClose }: { quote?: Quote; onClose: () => void }) {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const { data: contacts = [] } = useContacts(companyId)
  const { data: accounts = [] } = useAccounts(companyId)
  const { data: settings } = useBooksSettings(companyId)
  const [contactId, setContactId] = useState(quote ? String(quote.contactId) : '')
  const [issueDate, setIssueDate] = useState(quote?.issueDate ?? today())
  const [expiryDate, setExpiryDate] = useState(quote?.expiryDate ?? '')
  const [reference, setReference] = useState(quote?.reference ?? '')
  const [lines, setLines] = useState<EditLine[]>(fromSalesLines(quote?.lines))
  const save = useMutation({
    mutationFn: () => {
      const body = { contactId: Number(contactId), issueDate, expiryDate: expiryDate || undefined, reference: reference || undefined, lines: toLineRequests(lines) }
      return quote ? api.put(`${base}/quotes/${quote.id}`, body) : api.post(`${base}/quotes`, body)
    },
    onSuccess: () => { toast.success('Draft quote saved'); qc.invalidateQueries({ queryKey: ['quotes', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal wide title={quote ? `Edit ${quote.number}` : 'New quote'} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <div className="grid sm:grid-cols-4 gap-3">
          <Field label="Customer">
            <select className="input" value={contactId} onChange={(e) => setContactId(e.target.value)} required>
              <option value="">Choose…</option>
              {contacts.filter((c) => c.customer && c.status === 'ACTIVE').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" className="input" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required /></Field>
          <Field label="Expires" hint="Blank: 30 days"><input type="date" className="input" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} /></Field>
          <Field label="Reference"><input className="input" value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        </div>
        <LineEditor lines={lines} onChange={setLines} accounts={accounts} vatRegistered={!!settings?.vatRegistered} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>Save draft</button>
        </div>
      </form>
    </Modal>
  )
}

// ── Repeating invoices ──────────────────────────────────────────────────────

function RepeatingList() {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const [creating, setCreating] = useState(false)
  const { data = [], isLoading } = useQuery({
    queryKey: ['repeating', companyId],
    queryFn: async () => (await api.get<ApiResponse<Repeating[]>>(`${base}/repeating-invoices`)).data.data,
  })
  const act = useMutation({
    mutationFn: ({ id, what }: { id: number; what: 'pause' | 'resume' | 'delete' }) =>
      what === 'delete' ? api.delete(`${base}/repeating-invoices/${id}`) : api.post(`${base}/repeating-invoices/${id}/${what}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['repeating', companyId] }),
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">Invoices are raised early each morning on their scheduled date.</p>
        {canPost && <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={15} className="inline mr-1" />New repeating invoice</button>}
      </div>
      {isLoading ? <Loading /> : data.length === 0 ? <Empty title="No repeating invoices" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100">
              <tr><th className="p-3">Customer</th><th className="p-3">Every</th><th className="p-3">Next</th><th className="p-3">Then</th>
                <th className="p-3 text-right">Total</th><th className="p-3">Status</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id} className="border-b border-slate-50">
                  <td className="p-3">{r.contactName}{r.reference && <span className="text-slate-400"> · {r.reference}</span>}</td>
                  <td className="p-3">{r.frequencyMonths === 1 ? 'month' : `${r.frequencyMonths} months`}</td>
                  <td className="p-3">{fmtDate(r.nextRunDate)}</td>
                  <td className="p-3">{r.autoSend ? 'approve & email' : r.autoApprove ? 'approve' : 'leave as draft'}</td>
                  <td className="p-3 text-right"><Money value={r.total} /></td><td className="p-3"><StatusBadge status={r.status} /></td>
                  <td className="p-3 text-right space-x-1 whitespace-nowrap">
                    {canPost && <button className="btn-ghost text-xs" onClick={() => act.mutate({ id: r.id, what: r.status === 'ACTIVE' ? 'pause' : 'resume' })}>
                      {r.status === 'ACTIVE' ? 'Pause' : 'Resume'}</button>}
                    {canPost && <button className="btn-ghost text-xs text-red-600" onClick={() => act.mutate({ id: r.id, what: 'delete' })}>Delete</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && <RepeatingEditor onClose={() => setCreating(false)} />}
    </div>
  )
}

function RepeatingEditor({ onClose }: { onClose: () => void }) {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const { data: contacts = [] } = useContacts(companyId)
  const { data: accounts = [] } = useAccounts(companyId)
  const { data: settings } = useBooksSettings(companyId)
  const [contactId, setContactId] = useState('')
  const [reference, setReference] = useState('')
  const [frequencyMonths, setFreq] = useState('1')
  const [nextRunDate, setNext] = useState(today())
  const [mode, setMode] = useState<'draft' | 'approve' | 'send'>('draft')
  const [lines, setLines] = useState<EditLine[]>([blankLine()])
  const save = useMutation({
    mutationFn: () => api.post(`${base}/repeating-invoices`, {
      contactId: Number(contactId), reference: reference || undefined, frequencyMonths: Number(frequencyMonths), nextRunDate,
      autoApprove: mode !== 'draft', autoSend: mode === 'send', lines: toLineRequests(lines) }),
    onSuccess: () => { toast.success('Repeating invoice saved'); qc.invalidateQueries({ queryKey: ['repeating', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal wide title="New repeating invoice" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <div className="grid sm:grid-cols-5 gap-3">
          <Field label="Customer">
            <select className="input" value={contactId} onChange={(e) => setContactId(e.target.value)} required>
              <option value="">Choose…</option>
              {contacts.filter((c) => c.customer && c.status === 'ACTIVE').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Every (months)"><input type="number" min={1} max={24} className="input" value={frequencyMonths} onChange={(e) => setFreq(e.target.value)} required /></Field>
          <Field label="First invoice date"><input type="date" className="input" value={nextRunDate} onChange={(e) => setNext(e.target.value)} required /></Field>
          <Field label="Then">
            <select className="input" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
              <option value="draft">Leave as draft</option><option value="approve">Approve</option><option value="send">Approve and email</option>
            </select>
          </Field>
          <Field label="Reference"><input className="input" value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        </div>
        <LineEditor lines={lines} onChange={setLines} accounts={accounts} vatRegistered={!!settings?.vatRegistered} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>Save</button>
        </div>
      </form>
    </Modal>
  )
}
