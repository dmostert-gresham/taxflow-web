import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { Item, StockMovement } from './types'
import { useBooks } from './context'
import { useAccounts, useItems, today } from './useBooks'
import { Money, Loading, Empty, Modal, Field, StatusBadge, fmtDate } from './ui'

/** Products and services; tracked items keep stock at weighted average cost. */
export default function ItemsPage() {
  const { companyId, canPost } = useBooks()
  const { data = [], isLoading } = useItems(companyId)
  const [editing, setEditing] = useState<Item | 'new' | null>(null)
  const [stock, setStock] = useState<Item | null>(null)
  const value = data.filter((i) => i.tracked).reduce((s, i) => s + i.totalValue, 0)
  return (
    <div className="space-y-3">
      <div className="flex justify-between items-end">
        <p className="text-sm text-slate-500">Stock on hand: <Money value={value} /></p>
        {canPost && <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={15} className="inline mr-1" />New item</button>}
      </div>
      {isLoading ? <Loading /> : data.length === 0 ? <Empty title="No items yet">Items fill in invoice and bill lines; tracked items also keep count of your stock.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400 border-b border-slate-100"><tr><th className="p-3">Code</th><th className="p-3">Name</th>
              <th className="p-3 text-right">Sale price</th><th className="p-3 text-right">On hand</th><th className="p-3 text-right">Avg cost</th><th className="p-3 text-right">Value</th><th /></tr></thead>
            <tbody>{data.map((i) => (
              <tr key={i.id} className="border-b border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => setEditing(i)}>
                <td className="p-3 font-medium">{i.code}</td><td className="p-3">{i.name} {i.status === 'ARCHIVED' && <StatusBadge status="ARCHIVED" />}</td>
                <td className="p-3 text-right">{i.salePrice != null && <Money value={i.salePrice} />}</td>
                <td className="p-3 text-right">{i.tracked ? i.quantityOnHand : <span className="text-slate-400">not tracked</span>}</td>
                <td className="p-3 text-right">{i.tracked && i.averageCost != null && <Money value={i.averageCost} />}</td>
                <td className="p-3 text-right">{i.tracked && <Money value={i.totalValue} />}</td>
                <td className="p-3 text-right">{i.tracked && <button className="text-xs text-blue hover:underline" onClick={(e) => { e.stopPropagation(); setStock(i) }}>Stock</button>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {editing && <ItemEditor item={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {stock && <StockDialog item={data.find((x) => x.id === stock.id) ?? stock} onClose={() => setStock(null)} />}
    </div>
  )
}

function ItemEditor({ item, onClose }: { item?: Item; onClose: () => void }) {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const { data: accounts = [] } = useAccounts(companyId)
  const active = accounts.filter((a) => a.status === 'ACTIVE' && !a.systemRole)
  const [f, setF] = useState({
    code: item?.code ?? '', name: item?.name ?? '', tracked: item?.tracked ?? false,
    salePrice: item?.salePrice != null ? String(item.salePrice) : '', salesAccountId: item?.salesAccountId ? String(item.salesAccountId) : '',
    purchasePrice: item?.purchasePrice != null ? String(item.purchasePrice) : '', purchaseAccountId: item?.purchaseAccountId ? String(item.purchaseAccountId) : '',
    inventoryAccountId: item?.inventoryAccountId ? String(item.inventoryAccountId) : '', cogsAccountId: item?.cogsAccountId ? String(item.cogsAccountId) : '',
  })
  const num = (s: string) => (s === '' ? undefined : Number(s))
  const save = useMutation({
    mutationFn: () => {
      const body = { code: f.code, name: f.name, tracked: f.tracked, salePrice: num(f.salePrice), salesAccountId: num(f.salesAccountId),
        purchasePrice: num(f.purchasePrice), purchaseAccountId: num(f.purchaseAccountId),
        inventoryAccountId: num(f.inventoryAccountId), cogsAccountId: num(f.cogsAccountId) }
      return item ? api.put(`${base}/items/${item.id}`, body) : api.post(`${base}/items`, body)
    },
    onSuccess: () => { toast.success('Item saved'); qc.invalidateQueries({ queryKey: ['items', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const archive = useMutation({
    mutationFn: () => api.post(`${base}/items/${item!.id}/archive`, null, { params: { archived: item!.status !== 'ARCHIVED' } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['items', companyId] }); onClose() },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  const select = (key: keyof typeof f, list: typeof active, placeholder: string) => (
    <select className="input" value={f[key] as string} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
      <option value="">{placeholder}</option>{list.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select>
  )
  return (
    <Modal title={item ? item.name : 'New item'} onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <fieldset disabled={!canPost} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <Field label="Code"><input required className="input" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
            <div className="col-span-2"><Field label="Name"><input required className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field></div>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.tracked} onChange={(e) => setF({ ...f, tracked: e.target.checked })} />
            Track stock (count it, and post cost of sales when it's sold)</label>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Sale price"><input className="input" inputMode="decimal" value={f.salePrice} onChange={(e) => setF({ ...f, salePrice: e.target.value })} /></Field>
            <Field label="Sales account">{select('salesAccountId', active.filter((a) => a.type === 'INCOME'), 'Choose on each invoice')}</Field>
            <Field label="Purchase price"><input className="input" inputMode="decimal" value={f.purchasePrice} onChange={(e) => setF({ ...f, purchasePrice: e.target.value })} /></Field>
            {f.tracked
              ? <Field label="Inventory account">{select('inventoryAccountId', active.filter((a) => a.type === 'ASSET'), '630 Inventory')}</Field>
              : <Field label="Purchase account">{select('purchaseAccountId', active.filter((a) => a.type === 'EXPENSE' || a.type === 'ASSET'), 'Choose on each bill')}</Field>}
            {f.tracked && <Field label="Cost of sales account">{select('cogsAccountId', active.filter((a) => a.type === 'EXPENSE'), '310 Cost of Sales')}</Field>}
          </div>
        </fieldset>
        {canPost && <div className="flex justify-end gap-2">
          {item && <button type="button" className="btn-outline" onClick={() => archive.mutate()}>{item.status === 'ARCHIVED' ? 'Restore' : 'Archive'}</button>}
          <button className="btn-primary" disabled={save.isPending}>Save</button></div>}
      </form>
    </Modal>
  )
}

const KIND: Record<string, string> = { BILL: 'Bill', SALE: 'Sale', SALES_CREDIT: 'Customer credit', SUPPLIER_CREDIT: 'Supplier credit', ADJUSTMENT: 'Adjustment', VOID: 'Voided' }

function StockDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const { companyId, base, canPost } = useBooks()
  const qc = useQueryClient()
  const { data: moves = [], isLoading } = useQuery({
    queryKey: ['item-movements', companyId, item.id],
    queryFn: async () => (await api.get<ApiResponse<StockMovement[]>>(`${base}/items/${item.id}/movements`)).data.data,
  })
  const [f, setF] = useState({ date: today(), quantityChange: '', unitCost: '', note: '' })
  const adjust = useMutation({
    mutationFn: () => api.post(`${base}/items/${item.id}/adjustments`, { date: f.date, quantityChange: Number(f.quantityChange),
      unitCost: f.unitCost ? Number(f.unitCost) : undefined, note: f.note || undefined }),
    onSuccess: () => {
      toast.success('Stock adjusted'); setF({ ...f, quantityChange: '', unitCost: '', note: '' })
      qc.invalidateQueries({ queryKey: ['items', companyId] }); qc.invalidateQueries({ queryKey: ['item-movements', companyId, item.id] })
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <Modal wide title={`${item.code} · ${item.name}`} onClose={onClose}>
      <p className="text-sm">On hand <b>{item.quantityOnHand}</b> · value <Money value={item.totalValue} />{item.averageCost != null && <> · average <Money value={item.averageCost} /></>}</p>
      {canPost && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); adjust.mutate() }}>
          <Field label="Date"><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Add (+) / remove (−)"><input required className="input w-28" inputMode="decimal" value={f.quantityChange} onChange={(e) => setF({ ...f, quantityChange: e.target.value })} /></Field>
          {Number(f.quantityChange) > 0 && <Field label="Cost per unit"><input className="input w-28" inputMode="decimal" placeholder="average" value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: e.target.value })} /></Field>}
          <Field label="Reason"><input className="input" placeholder="Stock count, damaged…" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          <button className="btn-outline mb-[22px]" disabled={adjust.isPending}>Adjust</button>
        </form>
      )}
      {isLoading ? <Loading /> : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-400"><tr><th>Date</th><th>Movement</th><th>Note</th><th className="text-right">Qty</th><th className="text-right">Value</th></tr></thead>
          <tbody>{moves.map((m) => (
            <tr key={m.id} className="border-t border-slate-50"><td className="py-1">{fmtDate(m.date)}</td><td>{KIND[m.kind] ?? m.kind}</td>
              <td className="text-slate-500">{m.note}</td><td className="text-right">{m.quantity}</td><td className="text-right"><Money value={m.value} /></td></tr>))}</tbody>
        </table>
      )}
      <p className="text-xs text-slate-400">Adjustments post between Inventory and Cost of Sales. Stock is valued at weighted average cost.</p>
    </Modal>
  )
}
