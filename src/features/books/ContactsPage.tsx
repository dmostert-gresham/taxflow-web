import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { Contact } from './types'
import { useBooks } from './context'
import { downloadFile } from './useBooks'
import { Money, Loading, Empty, StatusBadge, Modal, Field } from './ui'
import { SendForm } from './SalesPage'

export default function ContactsPage() {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const [statementFor, setStatementFor] = useState<Contact | null>(null)
  const [search, setSearch] = useState('')
  const { data = [], isLoading } = useQuery({
    queryKey: ['contacts', companyId],
    queryFn: async () => (await api.get<ApiResponse<Contact[]>>(`${base}/contacts`)).data.data,
  })
  const archive = useMutation({
    mutationFn: (c: Contact) => api.post(`${base}/contacts/${c.id}/${c.status === 'ACTIVE' ? 'archive' : 'restore'}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contacts', companyId] }),
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const shown = data.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        <input className="input w-64" placeholder="Search contacts" value={search} onChange={(e) => setSearch(e.target.value)} />
        {canPost && <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={15} className="inline mr-1" />New contact</button>}
      </div>
      {isLoading ? <Loading /> : shown.length === 0 ? <Empty title="No contacts yet" /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100">
              <tr><th className="p-3">Name</th><th className="p-3">Type</th><th className="p-3">Email</th>
                <th className="p-3 text-right">They owe</th><th className="p-3 text-right">We owe</th><th className="p-3">Status</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id} className="border-b border-slate-50">
                  <td className="p-3 font-medium">{c.name}</td>
                  <td className="p-3">{[c.customer && 'customer', c.supplier && 'supplier'].filter(Boolean).join(', ')}</td>
                  <td className="p-3">{c.email}</td>
                  <td className="p-3 text-right"><Money value={c.outstanding} /></td>
                  <td className="p-3 text-right"><Money value={c.weOwe} /></td>
                  <td className="p-3"><StatusBadge status={c.status} /></td>
                  <td className="p-3 text-right whitespace-nowrap space-x-1">
                    {c.customer && <button className="btn-ghost text-xs" onClick={() => setStatementFor(c)}>Statement</button>}
                    {canPost && <button className="btn-ghost text-xs" onClick={() => setEditing(c)}>Edit</button>}
                    {canPost && <button className="btn-ghost text-xs" onClick={() => archive.mutate(c)}>{c.status === 'ACTIVE' ? 'Archive' : 'Restore'}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <ContactEditor contact={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {statementFor && (
        <Modal title={`Statement · ${statementFor.name}`} onClose={() => setStatementFor(null)}>
          <p className="text-sm text-slate-500">Open invoices and unused credit notes as at today, with ageing.</p>
          <button className="btn-outline" onClick={() => downloadFile(`${base}/contacts/${statementFor.id}/statement`, 'statement.pdf', true)}>View PDF</button>
          {canPost && <SendForm path={`${base}/contacts/${statementFor.id}/statement/send`} onDone={() => setStatementFor(null)} />}
        </Modal>
      )}
    </div>
  )
}

function ContactEditor({ contact, onClose }: { contact?: Contact; onClose: () => void }) {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const [f, setF] = useState({
    name: contact?.name ?? '', customer: contact?.customer ?? true, supplier: contact?.supplier ?? false,
    email: contact?.email ?? '', phoneNumber: contact?.phoneNumber ?? '', tin: contact?.tin ?? '',
    vatNumber: contact?.vatNumber ?? '', paymentTermsDays: String(contact?.paymentTermsDays ?? 30),
  })
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, email: f.email || undefined, phoneNumber: f.phoneNumber || undefined, tin: f.tin || undefined,
        vatNumber: f.vatNumber || undefined, paymentTermsDays: Number(f.paymentTermsDays) }
      return contact ? api.put(`${base}/contacts/${contact.id}`, body) : api.post(`${base}/contacts`, body)
    },
    onSuccess: () => { toast.success('Contact saved'); qc.invalidateQueries({ queryKey: ['contacts', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal title={contact ? `Edit ${contact.name}` : 'New contact'} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <Field label="Name"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.customer} onChange={(e) => setF({ ...f, customer: e.target.checked })} />Customer</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.checked })} />Supplier</label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Email"><input type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Phone"><input className="input" value={f.phoneNumber} onChange={(e) => setF({ ...f, phoneNumber: e.target.value })} /></Field>
          <Field label="TIN"><input className="input" value={f.tin} onChange={(e) => setF({ ...f, tin: e.target.value })} /></Field>
          <Field label="VAT number"><input className="input" value={f.vatNumber} onChange={(e) => setF({ ...f, vatNumber: e.target.value })} /></Field>
          <Field label="Payment terms (days)"><input type="number" min={0} className="input" value={f.paymentTermsDays} onChange={(e) => setF({ ...f, paymentTermsDays: e.target.value })} /></Field>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>Save</button>
        </div>
      </form>
    </Modal>
  )
}
