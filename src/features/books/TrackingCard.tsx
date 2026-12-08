import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { api, extractErrorMessage } from '../../api/client'
import { useBooks } from './context'
import { useTracking } from './useBooks'
import { Loading } from './ui'

/** Up to two tracking categories (e.g. Department, Project) and their options. Admins only. */
export default function TrackingCard() {
  const { companyId, base } = useBooks()
  const qc = useQueryClient()
  const { data: categories = [], isLoading } = useTracking(companyId)
  const [newCategory, setNewCategory] = useState('')
  const [newOption, setNewOption] = useState<Record<number, string>>({})
  const refresh = () => qc.invalidateQueries({ queryKey: ['tracking', companyId] })
  const run = useMutation({
    mutationFn: (f: () => Promise<unknown>) => f(),
    onSuccess: refresh,
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  if (isLoading) return <div className="card p-6"><Loading /></div>
  return (
    <div className="card p-6 space-y-4">
      <div>
        <h2 className="font-semibold text-navy">Tracking categories</h2>
        <p className="text-sm text-slate-500">Tag invoice, bill and journal lines (for example by department or project) and filter the profit and loss by them.</p>
      </div>
      {categories.map((c) => (
        <div key={c.id} className="space-y-2">
          <div className="font-medium text-sm">{c.name}</div>
          <div className="flex flex-wrap gap-2">
            {c.options.map((o) => (
              <span key={o.id} className={`text-xs rounded-full px-2 py-1 border ${o.status === 'ARCHIVED' ? 'text-slate-400 line-through' : ''}`}>
                {o.name}
                <button className="ml-1 text-slate-400 hover:text-navy" title={o.status === 'ARCHIVED' ? 'Restore' : 'Archive'}
                  onClick={() => run.mutate(() => api.put(`${base}/tracking/options/${o.id}`, null, { params: { archived: o.status !== 'ARCHIVED' } }))}>
                  {o.status === 'ARCHIVED' ? '↺' : '×'}</button>
              </span>))}
          </div>
          <form className="flex gap-2" onSubmit={(e) => {
            e.preventDefault()
            const name = newOption[c.id]?.trim()
            if (name) run.mutate(async () => { await api.post(`${base}/tracking/${c.id}/options`, { name }); setNewOption({ ...newOption, [c.id]: '' }) })
          }}>
            <input className="input py-1 text-sm" placeholder={`New ${c.name.toLowerCase()} option`} value={newOption[c.id] ?? ''}
              onChange={(e) => setNewOption({ ...newOption, [c.id]: e.target.value })} />
            <button className="btn-outline text-sm">Add</button>
          </form>
        </div>
      ))}
      {categories.length < 2 && (
        <form className="flex gap-2" onSubmit={(e) => {
          e.preventDefault()
          if (newCategory.trim()) run.mutate(async () => { await api.post(`${base}/tracking`, { name: newCategory.trim() }); setNewCategory('') })
        }}>
          <input className="input py-1 text-sm" placeholder="New category, e.g. Department" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
          <button className="btn-outline text-sm">Add category</button>
        </form>
      )}
    </div>
  )
}
