import type { TrackingCategory } from './types'

/** One select per tracking category; value is the chosen option ids (at most one per category). */
export function TrackingPicker({ categories, value, onChange }: {
  categories: TrackingCategory[]; value: number[]; onChange: (ids: number[]) => void
}) {
  if (!categories.length) return null
  return (
    <div className="flex gap-1">
      {categories.map((c) => {
        const ids = new Set(c.options.map((o) => o.id))
        const current = value.find((v) => ids.has(v)) ?? ''
        return (
          <select key={c.id} aria-label={c.name} title={c.name} className="input py-1 text-xs min-w-[7rem]" value={current}
            onChange={(e) => {
              const rest = value.filter((v) => !ids.has(v))
              onChange(e.target.value ? [...rest, Number(e.target.value)] : rest)
            }}>
            <option value="">{c.name}…</option>
            {c.options.filter((o) => o.status === 'ACTIVE' || o.id === current).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        )
      })}
    </div>
  )
}
