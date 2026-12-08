import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { Employee, PayRun, PayslipRow, PayrollMonthlyReturn } from './types'
import { useBooks } from './context'
import { downloadFile } from './useBooks'
import { Money, Loading, Empty, StatusBadge, Modal, Field, Tabs, fmtDate } from './ui'

type Tab = 'runs' | 'employees' | 'returns'

function lastMonthEnd(): string {
  const d = new Date(); d.setDate(0)
  return iso(d)
}
function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function monthEndOf(month: string) {
  const [y, m] = month.split('-').map(Number)
  return iso(new Date(y, m, 0))
}

/** RunPayroll: employees, monthly pay runs, and PAYE / SSC totals. Organisation admins only. */
export default function PayrollPage() {
  const { canAdmin } = useBooks()
  const [tab, setTab] = useState<Tab>('runs')
  if (!canAdmin) return <Empty title="Payroll is only visible to the owner and admins">Salaries are private, so only admins can see them.</Empty>
  return (
    <div className="space-y-4">
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'runs', label: 'Pay runs' }, { id: 'employees', label: 'Employees' }, { id: 'returns', label: 'PAYE & SSC' }]} />
      {tab === 'runs' && <PayRuns />}
      {tab === 'employees' && <Employees />}
      {tab === 'returns' && <Returns />}
    </div>
  )
}

function usePayRuns() {
  const { companyId, base } = useBooks()
  return useQuery({
    queryKey: ['pay-runs', companyId],
    queryFn: async () => (await api.get<ApiResponse<PayRun[]>>(`${base}/payroll/pay-runs`)).data.data,
  })
}

function PayRuns() {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const { data = [], isLoading } = usePayRuns()
  const [month, setMonth] = useState(lastMonthEnd().slice(0, 7))
  const [open, setOpen] = useState<number | null>(null)
  const create = useMutation({
    mutationFn: async () => (await api.post<ApiResponse<PayRun>>(`${base}/payroll/pay-runs`, { periodEnd: monthEndOf(month) })).data.data,
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['pay-runs', companyId] }); setOpen(r.id) },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const run = data.find((r) => r.id === open)
  return (
    <div className="space-y-3">
      <div className="flex justify-end items-end gap-2">
        <Field label="Month"><input type="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
        <button className="btn-primary mb-[22px]" disabled={!month || create.isPending} onClick={() => create.mutate()}>
          <Plus size={15} className="inline mr-1" />New pay run</button>
      </div>
      {isLoading ? <Loading /> : data.length === 0 ? <Empty title="No pay runs yet">Add your employees, then start a pay run for the month.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100"><tr>
              <th className="p-3">Month</th><th className="p-3 text-right">Gross</th><th className="p-3 text-right">PAYE</th>
              <th className="p-3 text-right">Net pay</th><th className="p-3">Status</th></tr></thead>
            <tbody>{data.map((r) => (
              <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => setOpen(r.id)}>
                <td className="p-3">{fmtDate(r.periodEnd)}</td><td className="p-3 text-right"><Money value={r.gross} /></td>
                <td className="p-3 text-right"><Money value={r.paye} /></td><td className="p-3 text-right"><Money value={r.net} /></td>
                <td className="p-3"><StatusBadge status={r.status} /></td></tr>))}</tbody>
          </table>
        </div>
      )}
      {run && <PayRunDetail run={run} onClose={() => setOpen(null)} />}
    </div>
  )
}

function PayRunDetail({ run, onClose }: { run: PayRun; onClose: () => void }) {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<PayslipRow | null>(null)
  const [ack, setAck] = useState(false)
  const refresh = () => qc.invalidateQueries({ queryKey: ['pay-runs', companyId] })
  const act = useMutation({
    mutationFn: (what: 'post' | 'void' | 'delete') => what === 'delete' ? api.delete(`${base}/payroll/pay-runs/${run.id}`)
      : api.post(`${base}/payroll/pay-runs/${run.id}/${what}`, null, { params: what === 'post' ? { acknowledgeUnverifiedRates: ack } : {} }),
    onSuccess: (_, what) => {
      toast.success(what === 'post' ? 'Pay run posted' : what === 'void' ? 'Pay run voided' : 'Pay run deleted')
      refresh(); if (what === 'delete') onClose()
      if (what !== 'delete') qc.invalidateQueries({ queryKey: ['journals', companyId] })
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const send = useMutation({
    mutationFn: async () => (await api.post<ApiResponse<{ sent: number; skipped: string[] }>>(`${base}/payroll/pay-runs/${run.id}/send`)).data.data,
    onSuccess: (r) => {
      toast.success(`Emailed ${r.sent} payslip${r.sent === 1 ? '' : 's'}`)
      if (r.skipped.length) toast(`No email address for ${r.skipped.join(', ')} — download their payslips instead`)
      refresh()
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const draft = run.status === 'DRAFT'
  return (
    <Modal wide title={`Pay run · ${fmtDate(run.periodEnd)}`} onClose={onClose}>
      <div className="text-sm text-slate-500">Tax year {run.taxYear} · paid {fmtDate(run.paymentDate)} · <StatusBadge status={run.status} />
        {run.vetApplies && ' · VET levy charged'}</div>
      {!run.ratesVerified && (
        <p className="text-sm text-amber-700 bg-amber-50 rounded p-2">TaxFuse hasn't yet confirmed the {run.taxYear} PAYE and Social Security
          rates against NamRA and the SSC. Check the payslips before posting.</p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-400"><tr><th>Employee</th><th className="text-right">Basic</th><th className="text-right">Extras</th>
            <th className="text-right">PAYE</th><th className="text-right">SSC</th><th className="text-right">Net</th><th /></tr></thead>
          <tbody>{run.payslips.map((p) => (
            <tr key={p.id} className={`border-t border-slate-50 ${draft ? 'hover:bg-slate-50 cursor-pointer' : ''}`} onClick={() => draft && setEditing(p)}>
              <td className="py-1.5">{p.employeeName}</td><td className="text-right"><Money value={p.basic} /></td>
              <td className="text-right" title={p.additionalDescription}>{p.additional > 0 && <Money value={p.additional} />}</td>
              <td className="text-right"><Money value={p.paye} /></td><td className="text-right"><Money value={p.sscEmployee} /></td>
              <td className="text-right font-medium"><Money value={p.net} /></td>
              <td className="text-right whitespace-nowrap pl-2">
                <button type="button" className="text-xs text-blue hover:underline" onClick={(e) => { e.stopPropagation()
                  downloadFile(`${base}/payroll/pay-runs/${run.id}/payslips/${p.id}/pdf`, `payslip-${p.employeeName}.pdf`).catch((err) => toast.error(extractErrorMessage(err))) }}>PDF</button>
                {p.emailedAt && <span className="text-xs text-slate-400" title={`Emailed ${p.emailedAt}`}> ✓</span>}
              </td></tr>))}
            <tr className="border-t border-slate-200 font-semibold"><td className="py-1.5">Total</td><td /><td />
              <td className="text-right"><Money value={run.paye} /></td><td className="text-right"><Money value={run.sscEmployee} /></td>
              <td className="text-right"><Money value={run.net} /></td><td /></tr></tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">Employer cost on top: Social Security <Money value={run.sscEmployer} />{run.vetApplies && <>, VET levy <Money value={run.vetLevy} /></>}.
        {draft && ' Click a payslip to change basic pay or add overtime, bonuses or allowances.'}</p>
      {draft && !run.ratesVerified && (
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          I've checked the payslips and want to post with these rates</label>
      )}
      <div className="flex justify-end gap-2">
        {draft && <>
          <button className="btn-outline text-red-600" onClick={() => act.mutate('delete')}>Delete</button>
          <button className="btn-primary" disabled={act.isPending || (!run.ratesVerified && !ack)} onClick={() => act.mutate('post')}>Post to the books</button>
        </>}
        {run.status === 'POSTED' && <>
          <button className="btn-outline text-red-600" onClick={() => act.mutate('void')}>Void</button>
          <button className="btn-primary" disabled={send.isPending} onClick={() => send.mutate()}>Email payslips</button>
        </>}
      </div>
      {editing && <PayslipEditor run={run} slip={editing} onClose={() => setEditing(null)} />}
    </Modal>
  )
}

function PayslipEditor({ run, slip, onClose }: { run: PayRun; slip: PayslipRow; onClose: () => void }) {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const [f, setF] = useState({ basic: String(slip.basic), additional: slip.additional ? String(slip.additional) : '', additionalDescription: slip.additionalDescription ?? '' })
  const save = useMutation({
    mutationFn: () => api.put(`${base}/payroll/pay-runs/${run.id}/payslips/${slip.id}`, {
      basic: Number(f.basic), additional: f.additional ? Number(f.additional) : 0, additionalDescription: f.additionalDescription }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['pay-runs', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal title={slip.employeeName} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <Field label="Basic pay"><input type="number" step="0.01" min="0" className="input" value={f.basic} onChange={(e) => setF({ ...f, basic: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Taxable extras" hint="Overtime, bonus, allowances"><input type="number" step="0.01" min="0" className="input" value={f.additional} onChange={(e) => setF({ ...f, additional: e.target.value })} /></Field>
          <Field label="Description"><input className="input" value={f.additionalDescription} onChange={(e) => setF({ ...f, additionalDescription: e.target.value })} /></Field>
        </div>
        <div className="flex justify-end"><button className="btn-primary" disabled={save.isPending}>Recalculate</button></div>
      </form>
    </Modal>
  )
}

const blankEmployee = { fullName: '', idNumber: '', tin: '', sscNumber: '', email: '', startDate: '', endDate: '', monthlySalary: '' }

function Employees() {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Employee | 'new' | null>(null)
  const { data = [], isLoading } = useQuery({
    queryKey: ['employees', companyId],
    queryFn: async () => (await api.get<ApiResponse<Employee[]>>(`${base}/payroll/employees`)).data.data,
  })
  const [f, setF] = useState(blankEmployee)
  const openEditor = (e: Employee | 'new') => {
    setEditing(e)
    setF(e === 'new' ? blankEmployee : { fullName: e.fullName, idNumber: e.idNumber ?? '', tin: e.tin ?? '', sscNumber: e.sscNumber ?? '',
      email: e.email ?? '', startDate: e.startDate, endDate: e.endDate ?? '', monthlySalary: String(e.monthlySalary) })
  }
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, endDate: f.endDate || null, email: f.email || null, monthlySalary: Number(f.monthlySalary) }
      return editing === 'new' ? api.post(`${base}/payroll/employees`, body) : api.put(`${base}/payroll/employees/${(editing as Employee).id}`, body)
    },
    onSuccess: () => { toast.success('Saved'); setEditing(null); qc.invalidateQueries({ queryKey: ['employees', companyId] }) },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <div className="space-y-3">
      <div className="flex justify-end"><button className="btn-primary" onClick={() => openEditor('new')}><Plus size={15} className="inline mr-1" />Add employee</button></div>
      {isLoading ? <Loading /> : data.length === 0 ? <Empty title="No employees yet" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100"><tr><th className="p-3">Name</th><th className="p-3">TIN</th>
              <th className="p-3">Started</th><th className="p-3 text-right">Monthly salary</th></tr></thead>
            <tbody>{data.map((e) => (
              <tr key={e.id} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => openEditor(e)}>
                <td className="p-3">{e.fullName}{e.endDate && <span className="text-xs text-slate-400"> · left {fmtDate(e.endDate)}</span>}</td>
                <td className="p-3 text-slate-500">{e.tin}</td><td className="p-3">{fmtDate(e.startDate)}</td>
                <td className="p-3 text-right"><Money value={e.monthlySalary} /></td></tr>))}</tbody>
          </table>
        </div>
      )}
      {editing && (
        <Modal title={editing === 'new' ? 'Add employee' : editing.fullName} onClose={() => setEditing(null)}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
            <Field label="Full name"><input required className="input" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="ID number"><input className="input" value={f.idNumber} onChange={(e) => setF({ ...f, idNumber: e.target.value })} /></Field>
              <Field label="TIN"><input className="input" value={f.tin} onChange={(e) => setF({ ...f, tin: e.target.value })} /></Field>
              <Field label="SSC number"><input className="input" value={f.sscNumber} onChange={(e) => setF({ ...f, sscNumber: e.target.value })} /></Field>
            </div>
            <Field label="Email"><input type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Start date"><input required type="date" className="input" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
              <Field label="End date"><input type="date" className="input" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></Field>
              <Field label="Monthly salary"><input required type="number" step="0.01" min="0" className="input" value={f.monthlySalary} onChange={(e) => setF({ ...f, monthlySalary: e.target.value })} /></Field>
            </div>
            <div className="flex justify-end"><button className="btn-primary" disabled={save.isPending}>Save</button></div>
          </form>
        </Modal>
      )}
    </div>
  )
}

function Returns() {
  const { companyId, base } = useBooks()
  const [month, setMonth] = useState(lastMonthEnd().slice(0, 7))
  const periodEnd = month ? monthEndOf(month) : ''
  const { data, isLoading } = useQuery({
    queryKey: ['payroll-return', companyId, periodEnd], enabled: !!periodEnd,
    queryFn: async () => (await api.get<ApiResponse<PayrollMonthlyReturn>>(`${base}/payroll/returns/monthly`, { params: { periodEnd } })).data.data,
  })
  return (
    <div className="card p-6 space-y-3 max-w-lg">
      <Field label="Month"><input type="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
      {isLoading ? <Loading /> : data && (
        <div className="text-sm grid grid-cols-2 gap-y-1">
          <span className="text-slate-500">Employees paid</span><span className="text-right">{data.employees}</span>
          <span className="text-slate-500">Taxable remuneration</span><span className="text-right"><Money value={data.taxable} /></span>
          <span className="font-medium">PAYE to pay NamRA</span><span className="text-right font-medium"><Money value={data.paye} /></span>
          <span className="font-medium">Social Security to pay the SSC</span><span className="text-right font-medium"><Money value={data.sscTotal} /></span>
          <span className="text-slate-500 pl-3">employees / employer</span><span className="text-right text-slate-500"><Money value={data.sscEmployee} /> / <Money value={data.sscEmployer} /></span>
          {data.vetLevy > 0 && <><span className="font-medium">VET levy</span><span className="text-right font-medium"><Money value={data.vetLevy} /></span></>}
        </div>
      )}
      <p className="text-xs text-slate-400">From posted pay runs only. Pay these from the bank: reconcile the payment against PAYE Payable, Social Security Payable or VET Levy Payable.</p>
    </div>
  )
}
