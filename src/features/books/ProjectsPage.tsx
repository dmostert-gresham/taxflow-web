import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Plus } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { Contact, Invoice, Project, TimeEntry } from './types'
import { useBooks } from './context'
import { useProjects, useAccounts, today } from './useBooks'
import { Money, Loading, Empty, Modal, Field, StatusBadge, fmtDate } from './ui'

const hrs = (minutes: number) => (minutes / 60).toFixed(2).replace(/\.?0+$/, '')

/** Customer projects: log time, invoice unbilled time, and see profitability from tagged invoice and bill lines. */
export default function ProjectsPage() {
  const { companyId, canPost } = useBooks()
  const { data = [], isLoading } = useProjects(companyId)
  const [editing, setEditing] = useState<Project | 'new' | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const [showClosed, setShowClosed] = useState(false)
  const shown = data.filter((p) => showClosed || p.status === 'IN_PROGRESS')
  return (
    <div className="space-y-3">
      <div className="flex justify-between items-end gap-2">
        <label className="text-sm text-slate-500 flex items-center gap-2">
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Show closed projects
        </label>
        {canPost && <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={15} className="inline mr-1" />New project</button>}
      </div>
      {isLoading ? <Loading /> : shown.length === 0 ? (
        <Empty title="No projects yet">Track time for a customer, invoice it, and tag invoice and bill lines to see what each job earns.</Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100"><tr>
              <th className="p-3">Project</th><th className="p-3">Customer</th><th className="p-3 text-right">Rate / h</th>
              <th className="p-3 text-right">Hours</th><th className="p-3 text-right">Unbilled</th><th className="p-3">Deadline</th><th className="p-3">Status</th></tr></thead>
            <tbody>{shown.map((p) => (
              <tr key={p.id} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => setOpenId(p.id)}>
                <td className="p-3 font-medium">{p.name}</td><td className="p-3">{p.contactName}</td>
                <td className="p-3 text-right"><Money value={p.hourlyRate} /></td>
                <td className="p-3 text-right tabular-nums">{p.hoursLogged}</td>
                <td className="p-3 text-right"><Money value={p.unbilledValue} /></td>
                <td className="p-3">{p.deadline && fmtDate(p.deadline)}</td>
                <td className="p-3"><StatusBadge status={p.status} /></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {editing && <ProjectEditor project={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {openId && <ProjectDetail id={openId} onClose={() => setOpenId(null)} onEdit={(p) => { setOpenId(null); setEditing(p) }} />}
    </div>
  )
}

function ProjectEditor({ project, onClose }: { project?: Project; onClose: () => void }) {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const { data: contacts = [] } = useQuery({
    queryKey: ['contacts', companyId],
    queryFn: async () => (await api.get<ApiResponse<Contact[]>>(`${base}/contacts`)).data.data,
  })
  const [f, setF] = useState({
    contactId: project ? String(project.contactId) : '', name: project?.name ?? '',
    hourlyRate: project ? String(project.hourlyRate) : '', estimate: project?.estimate != null ? String(project.estimate) : '',
    deadline: project?.deadline ?? '',
  })
  const save = useMutation({
    mutationFn: async () => {
      const body = { contactId: Number(f.contactId), name: f.name, hourlyRate: Number(f.hourlyRate || 0),
        estimate: f.estimate === '' ? undefined : Number(f.estimate), deadline: f.deadline || undefined }
      return project ? api.put(`${base}/projects/${project.id}`, body) : api.post(`${base}/projects`, body)
    },
    onSuccess: () => { toast.success('Project saved'); qc.invalidateQueries({ queryKey: ['projects', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal title={project ? `Edit ${project.name}` : 'New project'} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <Field label="Name"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required maxLength={255} /></Field>
        <Field label="Customer">
          <select className="input" value={f.contactId} onChange={(e) => setF({ ...f, contactId: e.target.value })} required>
            <option value="">Choose…</option>
            {contacts.filter((c) => c.customer && (c.status === 'ACTIVE' || String(c.id) === f.contactId)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Hourly rate" hint="Excl. VAT"><input className="input" inputMode="decimal" value={f.hourlyRate} onChange={(e) => setF({ ...f, hourlyRate: e.target.value })} required /></Field>
          <Field label="Estimate" hint="Optional budget"><input className="input" inputMode="decimal" value={f.estimate} onChange={(e) => setF({ ...f, estimate: e.target.value })} /></Field>
          <Field label="Deadline"><input type="date" className="input" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} /></Field>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>Save</button>
        </div>
      </form>
    </Modal>
  )
}

function ProjectDetail({ id, onClose, onEdit }: { id: number; onClose: () => void; onEdit: (p: Project) => void }) {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { data: p } = useQuery({
    queryKey: ['project', companyId, id],
    queryFn: async () => (await api.get<ApiResponse<Project>>(`${base}/projects/${id}`)).data.data,
  })
  const { data: entries = [] } = useQuery({
    queryKey: ['project-time', companyId, id],
    queryFn: async () => (await api.get<ApiResponse<TimeEntry[]>>(`${base}/projects/${id}/time`)).data.data,
  })
  const [logging, setLogging] = useState<TimeEntry | 'new' | null>(null)
  const [invoicing, setInvoicing] = useState(false)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['project', companyId, id] })
    qc.invalidateQueries({ queryKey: ['project-time', companyId, id] })
    qc.invalidateQueries({ queryKey: ['projects', companyId] })
  }
  const status = useMutation({
    mutationFn: (s: string) => api.post(`${base}/projects/${id}/status?status=${s}`),
    onSuccess: refresh, onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (entryId: number) => api.delete(`${base}/time/${entryId}`),
    onSuccess: () => { toast.success('Time entry deleted'); refresh() }, onError: (e) => toast.error(extractErrorMessage(e)),
  })
  if (!p) return <Modal wide title="Project" onClose={onClose}><Loading /></Modal>
  const prof = p.profitability
  const open = p.status === 'IN_PROGRESS'
  return (
    <Modal wide title={p.name} onClose={onClose}>
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap justify-between gap-2">
          <div className="text-slate-500">{p.contactName} · <Money value={p.hourlyRate} /> / hour{p.deadline && <> · due {fmtDate(p.deadline)}</>}</div>
          <StatusBadge status={p.status} />
        </div>
        {prof && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Invoiced"><Money value={prof.invoiced} /></Stat>
            <Stat label="Costs"><Money value={prof.costs} /></Stat>
            <Stat label="Profit"><Money value={prof.profit} /></Stat>
            <Stat label="Unbilled time"><Money value={prof.unbilledValue} /><div className="text-xs text-slate-400">{prof.unbilledHours} h</div></Stat>
            {prof.estimateRemaining != null && <Stat label="Estimate left"><Money value={prof.estimateRemaining} /></Stat>}
            <Stat label="Hours logged">{prof.hoursLogged}<div className="text-xs text-slate-400">{prof.billableHours} billable</div></Stat>
          </div>
        )}
        <p className="text-xs text-slate-400">Invoiced and costs come from approved invoices and bills whose lines are tagged with this project (in N$).</p>

        <div className="flex justify-between items-center">
          <div className="label">Time</div>
          {canPost && open && <div className="flex gap-2">
            <button className="btn-outline" onClick={() => setLogging('new')}>Log time</button>
            {!!prof?.unbilledValue && <button className="btn-primary" onClick={() => setInvoicing(true)}>Invoice time</button>}
          </div>}
        </div>
        {entries.length === 0 ? <p className="text-slate-400">No time logged yet.</p> : (
          <table className="w-full">
            <thead className="text-left text-xs text-slate-400"><tr><th>Date</th><th>Who</th><th>Description</th>
              <th className="text-right">Hours</th><th className="text-right">Value</th><th /></tr></thead>
            <tbody>{entries.map((t) => (
              <tr key={t.id} className="border-t border-slate-50">
                <td className="py-1.5">{fmtDate(t.date)}</td><td>{t.userName}</td>
                <td>{t.description}{!t.billable && <span className="ml-2 badge-gray">non-billable</span>}</td>
                <td className="text-right tabular-nums">{hrs(t.minutes)}</td>
                <td className="text-right">{t.billable && <Money value={t.value} />}</td>
                <td className="text-right whitespace-nowrap">
                  {t.invoiceNumber ? <span className="text-xs text-slate-500">{t.invoiceNumber}</span>
                    : canPost && open && <>
                      <button className="btn-ghost text-xs" onClick={() => setLogging(t)}>Edit</button>
                      <button className="btn-ghost text-xs text-red-600" onClick={() => remove.mutate(t.id)}>Delete</button>
                    </>}
                </td>
              </tr>))}</tbody>
          </table>
        )}

        {canPost && (
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button className="btn-outline" onClick={() => onEdit(p)}>Edit</button>
            <button className="btn-outline" onClick={() => status.mutate(open ? 'CLOSED' : 'IN_PROGRESS')}>{open ? 'Close project' : 'Reopen'}</button>
          </div>
        )}
      </div>
      {logging && <TimeEditor project={p} entry={logging === 'new' ? undefined : logging} onClose={() => setLogging(null)} onSaved={refresh} />}
      {invoicing && <InvoiceTimeDialog project={p} onClose={() => setInvoicing(false)}
        onDone={(inv) => { refresh(); qc.invalidateQueries({ queryKey: ['invoices', companyId] }); toast.success(`Draft ${inv.number} created`); navigate('/books/sales') }} />}
    </Modal>
  )
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-400">{label}</div><div className="font-semibold text-navy">{children}</div></div>
}

function TimeEditor({ project, entry, onClose, onSaved }: { project: Project; entry?: TimeEntry; onClose: () => void; onSaved: () => void }) {
  const { base } = useBooks()
  const [f, setF] = useState({
    date: entry?.date ?? today(), hours: entry ? hrs(entry.minutes) : '', description: entry?.description ?? '',
    billable: entry?.billable ?? true, hourlyRate: String(entry?.hourlyRate ?? project.hourlyRate),
  })
  const save = useMutation({
    mutationFn: () => {
      const body = { date: f.date, minutes: Math.round(Number(f.hours) * 60), description: f.description, billable: f.billable,
        hourlyRate: Number(f.hourlyRate) }
      return entry ? api.put(`${base}/time/${entry.id}`, body) : api.post(`${base}/projects/${project.id}/time`, body)
    },
    onSuccess: () => { toast.success('Time saved'); onSaved(); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal title={entry ? 'Edit time' : `Log time · ${project.name}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Date"><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required /></Field>
          <Field label="Hours" hint="e.g. 1.5"><input className="input" inputMode="decimal" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} required /></Field>
          <Field label="Rate / hour"><input className="input" inputMode="decimal" value={f.hourlyRate} onChange={(e) => setF({ ...f, hourlyRate: e.target.value })} required /></Field>
        </div>
        <Field label="What was done"><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} required maxLength={500} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.billable} onChange={(e) => setF({ ...f, billable: e.target.checked })} /> Billable</label>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>Save</button>
        </div>
      </form>
    </Modal>
  )
}

function InvoiceTimeDialog({ project, onClose, onDone }: { project: Project; onClose: () => void; onDone: (i: Invoice) => void }) {
  const { companyId, base } = useBooks()
  const { data: accounts = [] } = useAccounts(companyId)
  const income = accounts.filter((a) => a.status === 'ACTIVE' && !a.systemRole && a.type === 'INCOME')
  const [issueDate, setIssueDate] = useState(today())
  const [accountId, setAccountId] = useState('')
  const [detailed, setDetailed] = useState(false)
  const go = useMutation({
    mutationFn: async () => (await api.post<ApiResponse<Invoice>>(`${base}/projects/${project.id}/invoice-time`,
      { issueDate, accountId: accountId ? Number(accountId) : undefined, detailed })).data.data,
    onSuccess: onDone, onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal title={`Invoice time · ${project.name}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); go.mutate() }}>
        <p className="text-sm text-slate-500">Creates a draft invoice to {project.contactName} for all unbilled billable time
          (<Money value={project.profitability?.unbilledValue} />). Check and approve it under Sales.</p>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Invoice date"><input type="date" className="input" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required /></Field>
          <Field label="Sales account" hint="Blank: 200 Sales">
            <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">Default</option>
              {income.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}
            </select>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={detailed} onChange={(e) => setDetailed(e.target.checked)} /> One line per time entry (otherwise one line per rate)</label>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={go.isPending}>Create draft invoice</button>
        </div>
      </form>
    </Modal>
  )
}
