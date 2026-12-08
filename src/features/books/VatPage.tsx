import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { AlertTriangle, FileSpreadsheet } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { VatReturn } from './types'
import { useBooks } from './context'
import { useBooksSettings, downloadFile } from './useBooks'
import { Money, Loading, Empty, StatusBadge, Modal, Field, fmtDate } from './ui'

/** Last completed two-month period (Namibian VAT periods are bi-monthly). */
function suggestedPeriod() {
  const now = new Date()
  const end = new Date(Date.UTC(now.getFullYear(), now.getMonth() - (now.getMonth() % 2 === 0 ? 0 : 1), 0))
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 1, 1))
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) }
}

export default function VatPage() {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const { data: settings } = useBooksSettings(companyId)
  const [openId, setOpenId] = useState<number | null>(null)
  const [period, setPeriod] = useState(suggestedPeriod())
  const { data = [], isLoading } = useQuery({
    queryKey: ['vat-returns', companyId], enabled: !!settings?.vatRegistered,
    queryFn: async () => (await api.get<ApiResponse<VatReturn[]>>(`${base}/vat-returns`)).data.data,
  })
  const prepare = useMutation({
    mutationFn: () => api.post<ApiResponse<VatReturn>>(`${base}/vat-returns`, { periodStart: period.start, periodEnd: period.end }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['vat-returns', companyId] }); setOpenId(r.data.data.id) },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })

  if (settings && !settings.vatRegistered) {
    return <Empty title="This company isn't VAT registered">Turn on VAT registration under Settings to prepare VAT returns.</Empty>
  }
  return (
    <div className="space-y-4">
      {canPost && (
        <form className="card p-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); prepare.mutate() }}>
          <Field label="Period from"><input type="date" className="input" value={period.start} onChange={(e) => setPeriod({ ...period, start: e.target.value })} required /></Field>
          <Field label="to"><input type="date" className="input" value={period.end} onChange={(e) => setPeriod({ ...period, end: e.target.value })} required /></Field>
          <button className="btn-primary" disabled={prepare.isPending}>Prepare VAT return</button>
          <p className="text-xs text-slate-400 basis-full">Invoice basis, worked out from everything posted in the period.</p>
        </form>
      )}
      {isLoading ? <Loading /> : data.length === 0 ? <Empty title="No VAT returns yet" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100">
              <tr><th className="p-3">Period</th><th className="p-3">Due</th><th className="p-3 text-right">Output VAT</th><th className="p-3 text-right">Input VAT</th>
                <th className="p-3 text-right">Payable / (refund)</th><th className="p-3">Status</th></tr>
            </thead>
            <tbody>{data.map((r) => (
              <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => setOpenId(r.id)}>
                <td className="p-3">{fmtDate(r.periodStart)} – {fmtDate(r.periodEnd)}</td><td className="p-3">{fmtDate(r.dueDate)}</td>
                <td className="p-3 text-right"><Money value={r.figures.outputVat} /></td><td className="p-3 text-right"><Money value={r.figures.inputVat} /></td>
                <td className="p-3 text-right font-medium"><Money value={r.figures.netVat} /></td>
                <td className="p-3"><StatusBadge status={r.status} />{r.changedSinceFinalised && <AlertTriangle size={14} className="inline ml-1 text-orange-500" aria-label="Books changed since finalising" />}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {openId != null && <VatReturnDetail id={openId} onClose={() => setOpenId(null)} />}
    </div>
  )
}

function VatReturnDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { companyId, base, canAdmin, canPost } = useBooks()
  const qc = useQueryClient()
  const { data: r, isLoading } = useQuery({
    queryKey: ['vat-return', companyId, id],
    queryFn: async () => (await api.get<ApiResponse<VatReturn>>(`${base}/vat-returns/${id}`)).data.data,
  })
  const act = useMutation({
    mutationFn: (what: 'finalise' | 'delete') => what === 'delete' ? api.delete(`${base}/vat-returns/${id}`) : api.post(`${base}/vat-returns/${id}/finalise`),
    onSuccess: (_, what) => {
      toast.success(what === 'finalise' ? 'Finalised — the period is now locked' : 'Draft deleted')
      qc.invalidateQueries({ queryKey: ['vat-returns', companyId] })
      qc.invalidateQueries({ queryKey: ['books-settings', companyId] })
      if (what === 'delete') onClose(); else qc.invalidateQueries({ queryKey: ['vat-return', companyId, id] })
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const row = (label: string, v: number, strong = false) => (
    <div className={`flex justify-between py-1.5 border-b border-slate-50 ${strong ? 'font-semibold' : ''}`}><span>{label}</span><Money value={v} /></div>)
  return (
    <Modal wide title="VAT return" onClose={onClose}>
      {isLoading || !r ? <Loading /> : (
        <div className="space-y-4 text-sm">
          <div className="flex justify-between"><span>{fmtDate(r.periodStart)} – {fmtDate(r.periodEnd)} · due {fmtDate(r.dueDate)}</span><StatusBadge status={r.status} /></div>
          {r.changedSinceFinalised && <div className="rounded-lg bg-orange-50 text-orange-700 p-3">The books for this period changed after the return was finalised. These are the figures as finalised.</div>}
          <div className="grid sm:grid-cols-2 gap-6">
            <div><div className="label">Sales</div>
              {row('Standard-rated (excl. VAT)', r.figures.standardSupplies)}{row('Zero-rated', r.figures.zeroRatedSupplies)}
              {row('Exempt', r.figures.exemptSupplies)}{row('Output VAT', r.figures.outputVat, true)}</div>
            <div><div className="label">Purchases</div>
              {row('Standard-rated (excl. VAT)', r.figures.standardPurchases)}{row('Capital goods (excl. VAT)', r.figures.capitalPurchases)}
              {row('Input VAT', r.figures.inputVat, true)}</div>
          </div>
          <div className="flex justify-between text-base font-semibold border-t border-slate-200 pt-3">
            <span>{r.figures.netVat >= 0 ? 'VAT payable to NamRA' : 'VAT refundable'}</span><Money value={Math.abs(r.figures.netVat)} /></div>
          {r.otherVatAccountMovements !== 0 && <p className="text-xs text-slate-400">Other VAT-account entries in the period (e.g. payments to NamRA), not part of this return: <Money value={r.otherVatAccountMovements} /></p>}
          {!!r.lines?.length && (
            <details><summary className="cursor-pointer text-slate-500">{r.lines.length} entries in this return</summary>
              <table className="w-full mt-2"><tbody>{r.lines.map((l, i) => (
                <tr key={i} className="border-t border-slate-50"><td className="py-1">{fmtDate(l.date)}</td><td>{l.narration}</td><td className="text-slate-400">{l.section.toLowerCase()}</td>
                  <td className="text-right"><Money value={l.net} /></td><td className="text-right"><Money value={l.vat} /></td></tr>))}</tbody></table>
            </details>)}
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button className="btn-outline" onClick={() => downloadFile(`${base}/vat-returns/${id}?format=xlsx`, `vat-return-${r.periodStart}.xlsx`)}><FileSpreadsheet size={15} className="inline mr-1" />Excel</button>
            {r.status === 'DRAFT' && canPost && <button className="btn-outline text-red-600" onClick={() => act.mutate('delete')}>Delete draft</button>}
            {r.status === 'DRAFT' && canAdmin && <button className="btn-primary" disabled={act.isPending}
              onClick={() => { if (confirm(`Finalise and lock the books up to ${fmtDate(r.periodEnd)}?`)) act.mutate('finalise') }}>Finalise</button>}
          </div>
        </div>
      )}
    </Modal>
  )
}
