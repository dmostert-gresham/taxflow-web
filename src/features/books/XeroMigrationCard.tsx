import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { MigrationPreview } from './types'
import { useBooks } from './context'
import { Loading, Field, Money, Modal } from './ui'

interface XeroStatus { connected: boolean; tenantName?: string; status?: string; tokenExpired?: boolean }

const CALLBACK_MESSAGES: Record<string, [boolean, string]> = {
  connected: [true, 'Xero connected'],
  declined: [false, 'Xero access was not granted'],
  invalid: [false, 'That Xero link expired — connect again'],
  failed: [false, 'Connecting to Xero failed — try again'],
}

function lastMonthEnd(): string {
  const d = new Date(); d.setDate(0)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** MigrateFromXero: connect, preview against a conversion date, then import once. */
export default function XeroMigrationCard() {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [conversionDate, setConversionDate] = useState(lastMonthEnd())
  const [previewDate, setPreviewDate] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    const r = params.get('xero')
    if (!r) return
    const [ok, msg] = CALLBACK_MESSAGES[r] ?? [false, 'Xero connection finished']
    if (ok) toast.success(msg); else toast.error(msg)
    params.delete('xero'); setParams(params, { replace: true })
    qc.invalidateQueries({ queryKey: ['xero-status'] })
  }, [params, setParams, qc])

  const { data: status, isLoading } = useQuery({
    queryKey: ['xero-status'],
    queryFn: async () => (await api.get<ApiResponse<XeroStatus>>('/integrations/xero/status')).data.data,
  })
  const connect = useMutation({
    mutationFn: async () => (await api.get<ApiResponse<{ authUrl: string }>>('/integrations/xero/connect')).data.data.authUrl,
    onSuccess: (url) => { window.location.href = url },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const preview = useQuery({
    queryKey: ['xero-preview', companyId, previewDate], enabled: !!previewDate,
    queryFn: async () => (await api.get<ApiResponse<MigrationPreview>>(`${base}/ledger/migration/xero`,
      { params: { conversionDate: previewDate } })).data.data,
    retry: false,
  })
  const migrate = useMutation({
    mutationFn: () => api.post(`${base}/ledger/migration/xero`, null, { params: { conversionDate: previewDate } }),
    onSuccess: () => {
      toast.success('Imported from Xero'); setConfirming(false); setPreviewDate(null)
      qc.invalidateQueries()
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })

  if (isLoading) return <div className="card p-6"><Loading /></div>
  const connected = status?.connected && status.status !== 'ERROR'
  const p = preview.data
  return (
    <div className="card p-6 space-y-4">
      <div>
        <h2 className="font-semibold text-navy">Move from Xero</h2>
        <p className="text-sm text-slate-500">Brings in your chart of accounts, contacts, open invoices and bills, and Xero's balances on
          a conversion date. Xero is only read, and this can be done once.</p>
      </div>
      {!connected ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-slate-500">{status?.status === 'ERROR' ? 'Your Xero session expired.' : 'Xero isn’t connected.'}</span>
          <button className="btn-primary" disabled={connect.isPending} onClick={() => connect.mutate()}>Connect Xero</button>
        </div>
      ) : (
        <>
          <p className="text-sm">Connected to <span className="font-medium">{status?.tenantName}</span></p>
          <div className="flex items-end gap-2">
            <Field label="Conversion date" hint="Usually the last day of the month before you start using TaxFuse">
              <input type="date" className="input" value={conversionDate} onChange={(e) => setConversionDate(e.target.value)} />
            </Field>
            <button className="btn-outline mb-[22px]" disabled={!conversionDate || preview.isFetching}
              onClick={() => { setPreviewDate(conversionDate); if (previewDate === conversionDate) preview.refetch() }}>Preview</button>
          </div>
          {preview.isFetching && <Loading label="Reading Xero…" />}
          {preview.error && <p className="text-sm text-red-600">{extractErrorMessage(preview.error)}</p>}
          {p && !preview.isFetching && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                <span className="text-slate-500">Accounts</span><span>{p.accounts.length} ({p.newAccounts} new, {p.bankAccounts} bank)</span>
                <span className="text-slate-500">Contacts</span><span>{p.newContacts} new{p.matchedContacts > 0 && `, ${p.matchedContacts} matched`}</span>
                <span className="text-slate-500">Open sales documents</span><span>{p.salesInvoices} invoices, {p.salesCreditNotes} credit notes</span>
                <span className="text-slate-500">Open bills</span><span>{p.bills} bills, {p.supplierCreditNotes} credit notes</span>
                <span className="text-slate-500">Receivables / payables</span><span><Money value={p.receivables} /> / <Money value={p.payables} /></span>
              </div>
              {p.problems.map((m) => <p key={m} className="text-red-600">{m}</p>)}
              {p.warnings.map((m) => <p key={m} className="text-amber-700">{m}</p>)}
              <details>
                <summary className="cursor-pointer text-slate-500">Account mapping</summary>
                <table className="w-full text-xs mt-2">
                  <thead className="text-left text-slate-400"><tr><th>Xero</th><th>TaxFuse</th><th className="text-right">Balance</th></tr></thead>
                  <tbody>{p.accounts.map((a) => (
                    <tr key={a.xeroName + a.code} className="border-t border-slate-50">
                      <td className="py-1">{a.xeroCode} {a.xeroName}</td>
                      <td>{a.code} {a.name} <span className="text-slate-400">{a.action === 'NEW' ? 'new' : a.action === 'SYSTEM' ? 'control' : 'existing'}{a.taxLine === 'UNMAPPED' && ' · needs tax line'}</span></td>
                      <td className="text-right"><Money value={a.balance} /></td>
                    </tr>))}</tbody>
                </table>
              </details>
              <div className="flex justify-end">
                <button className="btn-primary" disabled={!p.ready} onClick={() => setConfirming(true)}>Import from Xero</button>
              </div>
            </div>
          )}
        </>
      )}
      {confirming && p && (
        <Modal title="Import from Xero?" onClose={() => setConfirming(false)}>
          <p className="text-sm">This posts opening balances dated {p.conversionDate}, creates {p.newAccounts} accounts and {p.newContacts} contacts,
            and enters {p.salesInvoices + p.salesCreditNotes + p.bills + p.supplierCreditNotes} open documents. It can only be done once.</p>
          <div className="flex justify-end gap-2">
            <button className="btn-outline" onClick={() => setConfirming(false)}>Cancel</button>
            <button className="btn-primary" disabled={migrate.isPending} onClick={() => migrate.mutate()}>Import</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
