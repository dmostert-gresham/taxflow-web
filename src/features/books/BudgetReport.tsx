import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { BudgetSummary, VarianceReport, VarianceRow } from './types'
import { useBooks } from './context'
import { Money, Loading, Empty, Field } from './ui'

/** CompareBudget: budget vs actual for whole months in the budget year. Favourable variances are positive. */
export default function BudgetReport() {
  const { companyId, base } = useBooks()
  const { data: budgets = [], isLoading } = useQuery({
    queryKey: ['budgets', companyId],
    queryFn: async () => (await api.get<ApiResponse<BudgetSummary[]>>(`${base}/budgets`)).data.data,
  })
  const [budgetId, setBudgetId] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  const budget = budgets.find((b) => String(b.id) === budgetId)
  useEffect(() => {
    if (!budgetId && budgets.length) setBudgetId(String(budgets[0].id))
  }, [budgets, budgetId])
  useEffect(() => {
    if (budget) {
      const start = budget.yearStart.slice(0, 7)
      const [y, m] = start.split('-').map(Number)
      const end = new Date(y, m - 1 + 11, 1)
      setRange({ from: start, to: `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}` })
    }
  }, [budget])
  const { data, isLoading: loadingReport, error } = useQuery({
    queryKey: ['budget-variance', companyId, budgetId, range], enabled: !!budgetId && !!range.from,
    queryFn: async () => (await api.get<ApiResponse<VarianceReport>>(`${base}/reports/budget-variance`,
      { params: { budgetId, from: `${range.from}-01`, to: `${range.to}-01` } })).data.data,
    retry: false,
  })
  if (isLoading) return <Loading />
  if (!budgets.length) return <Empty title="No budgets yet">Set one up under Budgets.</Empty>
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Budget"><select className="input" value={budgetId} onChange={(e) => setBudgetId(e.target.value)}>
          {budgets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        <Field label="From month"><input type="month" className="input" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
        <Field label="To month"><input type="month" className="input" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
      </div>
      {error && <p className="text-sm text-red-600">{extractErrorMessage(error)}</p>}
      {loadingReport || !data ? (!error && <Loading />) : (
        <div className="card p-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-400"><tr><th /><th className="text-right">Budget</th><th className="text-right">Actual</th>
              <th className="text-right">Variance</th><th className="text-right">%</th></tr></thead>
            <tbody>
              <Section title="Income" rows={data.income} total={data.totalIncome} />
              <Section title="Expenses" rows={data.expenses} total={data.totalExpenses} />
              <Row r={data.netProfit} strong />
            </tbody>
          </table>
          <p className="text-xs text-slate-400 mt-2">Positive variances are favourable: income above budget, or spending below it.</p>
        </div>
      )}
    </div>
  )
}

function Section({ title, rows, total }: { title: string; rows: VarianceRow[]; total: VarianceRow }) {
  return (
    <>
      <tr><td colSpan={5} className="pt-4 pb-1 font-semibold text-navy">{title}</td></tr>
      {rows.map((r) => <Row key={r.accountId} r={r} />)}
      <Row r={total} total />
    </>
  )
}

function Row({ r, total, strong }: { r: VarianceRow; total?: boolean; strong?: boolean }) {
  const cls = strong ? 'font-semibold border-t-2 border-slate-300' : total ? 'font-medium border-t border-slate-200' : 'border-b border-slate-50'
  return (
    <tr className={cls}>
      <td className={`py-1 ${total || strong ? '' : 'pl-3'}`}>{r.code} {r.name}</td>
      <td className="text-right"><Money value={r.budget} /></td><td className="text-right"><Money value={r.actual} /></td>
      <td className={`text-right ${r.variance < 0 ? 'text-red-600' : r.variance > 0 ? 'text-teal-dark' : ''}`}><Money value={r.variance} /></td>
      <td className="text-right text-slate-500">{r.variancePercent == null ? '' : `${r.variancePercent}%`}</td>
    </tr>
  )
}
