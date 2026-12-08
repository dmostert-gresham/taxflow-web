import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileSpreadsheet } from 'lucide-react'
import { api } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { ProfitAndLoss, BalanceSheet, AgedReceivables, ReportSection, TaxProfit } from './types'
import { useBooks } from './context'
import { useBooksSettings, downloadFile, financialYear, today, useTracking } from './useBooks'
import BudgetReport from './BudgetReport'
import { Money, Loading, Tabs, Field, fmtDate } from './ui'

type Report = 'pl' | 'budget' | 'bs' | 'aged' | 'payables' | 'tax'

export default function ReportsPage() {
  const { companyId } = useBooks()
  const { data: settings } = useBooksSettings(companyId)
  const [report, setReport] = useState<Report>('pl')
  if (!settings) return <Loading />
  return (
    <div className="space-y-4">
      <Tabs value={report} onChange={setReport} tabs={[{ id: 'pl', label: 'Profit and loss' }, { id: 'budget', label: 'Budget vs actual' }, { id: 'bs', label: 'Balance sheet' },
        { id: 'aged', label: 'Aged receivables' }, { id: 'payables', label: 'Aged payables' }, { id: 'tax', label: 'Profit for company tax' }]} />
      {report === 'pl' && <PL yearEndMonth={settings.financialYearEndMonth} />}
      {report === 'budget' && <BudgetReport />}
      {report === 'bs' && <BS />}
      {report === 'aged' && <Aged />}
      {report === 'payables' && <Aged payables />}
      {report === 'tax' && <Tax yearEndMonth={settings.financialYearEndMonth} />}
    </div>
  )
}

function SectionRows({ s }: { s: ReportSection }) {
  return (
    <>
      <tr><td colSpan={99} className="pt-4 pb-1 font-semibold text-navy">{s.title}</td></tr>
      {s.rows.map((r) => (
        <tr key={`${r.accountId}-${r.name}`} className="border-b border-slate-50">
          <td className="py-1 pl-3">{r.code} {r.name}</td>{r.amounts.map((a, i) => <td key={i} className="text-right"><Money value={a} /></td>)}
        </tr>))}
      <Total label={`Total ${s.title.toLowerCase()}`} values={s.totals} />
    </>
  )
}
const Total = ({ label, values, strong }: { label: string; values: number[]; strong?: boolean }) => (
  <tr className={strong ? 'font-semibold border-t-2 border-slate-300' : 'font-medium border-t border-slate-200'}>
    <td className="py-1.5">{label}</td>{values.map((v, i) => <td key={i} className="text-right"><Money value={v} /></td>)}
  </tr>
)

function PL({ yearEndMonth }: { yearEndMonth: number }) {
  const { companyId, base } = useBooks()
  const fy = financialYear(yearEndMonth)
  const [range, setRange] = useState({ from: fy.from, to: fy.to, compare: '0', tracking: '' })
  const { data: trackingCategories = [] } = useTracking(companyId)
  const params = { from: range.from, to: range.to, compare: range.compare, ...(range.tracking ? { trackingOptionId: range.tracking } : {}) }
  const { data, isLoading } = useQuery({
    queryKey: ['report-pl', companyId, params],
    queryFn: async () => (await api.get<ApiResponse<ProfitAndLoss>>(`${base}/reports/profit-and-loss`, { params })).data.data,
  })
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="From"><input type="date" className="input" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
        <Field label="To"><input type="date" className="input" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
        <Field label="Compare with"><select className="input" value={range.compare} onChange={(e) => setRange({ ...range, compare: e.target.value })}>
          {[0, 1, 2, 3, 5, 11].map((n) => <option key={n} value={n}>{n === 0 ? 'No comparison' : `${n} earlier period${n > 1 ? 's' : ''}`}</option>)}</select></Field>
        {trackingCategories.length > 0 && (
          <Field label="Only"><select className="input" value={range.tracking} onChange={(e) => setRange({ ...range, tracking: e.target.value })}>
            <option value="">Everything</option>
            {trackingCategories.map((c) => <optgroup key={c.id} label={c.name}>{c.options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup>)}
          </select></Field>
        )}
        <button className="btn-outline" onClick={() => downloadFile(`${base}/reports/profit-and-loss?from=${range.from}&to=${range.to}&compare=${range.compare}${range.tracking ? `&trackingOptionId=${range.tracking}` : ''}&format=xlsx`, `profit-and-loss-${range.from}.xlsx`)}>
          <FileSpreadsheet size={15} className="inline mr-1" />Excel</button>
      </div>
      {isLoading || !data ? <Loading /> : (
        <div className="card p-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-slate-400"><th /> {data.periods.map((p) => <th key={p.from} className="text-right font-normal">{fmtDate(p.from)} – {fmtDate(p.to)}</th>)}</tr></thead>
            <tbody>
              <SectionRows s={data.income} /><SectionRows s={data.costOfSales} /><Total label="Gross profit" values={data.grossProfit} />
              <SectionRows s={data.operatingExpenses} /><Total strong label="Net profit" values={data.netProfit} />
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function BS() {
  const { companyId, base } = useBooks()
  const [asAt, setAsAt] = useState(today())
  const { data, isLoading } = useQuery({
    queryKey: ['report-bs', companyId, asAt],
    queryFn: async () => (await api.get<ApiResponse<BalanceSheet>>(`${base}/reports/balance-sheet`, { params: { asAt } })).data.data,
  })
  return (
    <div className="space-y-3">
      <div className="flex items-end gap-3">
        <Field label="As at"><input type="date" className="input" value={asAt} onChange={(e) => setAsAt(e.target.value)} /></Field>
        <button className="btn-outline" onClick={() => downloadFile(`${base}/reports/balance-sheet?asAt=${asAt}&format=xlsx`, `balance-sheet-${asAt}.xlsx`)}><FileSpreadsheet size={15} className="inline mr-1" />Excel</button>
      </div>
      {isLoading || !data ? <Loading /> : (
        <div className="card p-4 overflow-x-auto">
          <table className="w-full text-sm"><tbody>
            <SectionRows s={data.assets} /><SectionRows s={data.liabilities} /><Total strong label="Net assets" values={[data.netAssets]} />
            <SectionRows s={data.equity} />
            <tr className="border-b border-slate-50"><td className="py-1 pl-3">Current year earnings</td><td className="text-right"><Money value={data.currentYearEarnings} /></td></tr>
            <Total strong label="Total equity" values={[data.totalEquity]} />
          </tbody></table>
          {!data.balanced && <p className="text-red-600 text-sm mt-2">The balance sheet doesn't balance — contact support.</p>}
        </div>
      )}
    </div>
  )
}

function Aged({ payables = false }: { payables?: boolean }) {
  const { companyId, base } = useBooks()
  const [asAt, setAsAt] = useState(today())
  const slug = payables ? 'aged-payables' : 'aged-receivables'
  const { data, isLoading } = useQuery({
    queryKey: ['report-aged', slug, companyId, asAt],
    queryFn: async () => (await api.get<ApiResponse<AgedReceivables>>(`${base}/reports/${slug}`, { params: { asAt } })).data.data,
  })
  const cols = ['current', 'days1to30', 'days31to60', 'days61to90', 'over90', 'total'] as const
  return (
    <div className="space-y-3">
      <div className="flex items-end gap-3">
        <Field label="As at"><input type="date" className="input" value={asAt} onChange={(e) => setAsAt(e.target.value)} /></Field>
        <button className="btn-outline" onClick={() => downloadFile(`${base}/reports/${slug}?asAt=${asAt}&format=xlsx`, `${slug}-${asAt}.xlsx`)}><FileSpreadsheet size={15} className="inline mr-1" />Excel</button>
      </div>
      {isLoading || !data ? <Loading /> : (
        <div className="card p-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-slate-400 text-right"><th className="text-left">{payables ? 'Supplier' : 'Customer'}</th><th>Current</th><th>1–30 days</th><th>31–60</th><th>61–90</th><th>90+</th><th>Total</th></tr></thead>
            <tbody>
              {data.rows.map((r) => <tr key={r.contactId} className="border-b border-slate-50"><td className="py-1.5">{r.contactName}</td>{cols.map((c) => <td key={c} className="text-right"><Money value={r[c]} /></td>)}</tr>)}
              <tr className="font-semibold border-t-2 border-slate-300"><td className="py-1.5">Total</td>{cols.map((c) => <td key={c} className="text-right"><Money value={data.totals[c]} /></td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Tax({ yearEndMonth }: { yearEndMonth: number }) {
  const { companyId, base } = useBooks()
  const [yearEnd, setYearEnd] = useState(financialYear(yearEndMonth).to)
  const { data, isLoading } = useQuery({
    queryKey: ['report-tax', companyId, yearEnd],
    queryFn: async () => (await api.get<ApiResponse<TaxProfit>>(`${base}/reports/tax-profit`, { params: { yearEnd } })).data.data,
  })
  const lbl = (s: string) => s.replace(/_/g, ' ').toLowerCase()
  return (
    <div className="space-y-3">
      <Field label="Financial year ending"><input type="date" className="input w-48" value={yearEnd} onChange={(e) => setYearEnd(e.target.value)} /></Field>
      {isLoading || !data ? <Loading /> : (
        <div className="card p-4 space-y-3 text-sm">
          <p className="text-slate-500">{fmtDate(data.from)} – {fmtDate(data.to)} ·{' '}
            {data.source === 'LEDGER' ? 'your company tax return uses this profit' : 'your company tax return currently uses the profit you enter; switch the source in Settings to use the books'}</p>
          {data.unmappedAccounts.length > 0 && <div className="rounded-lg bg-orange-50 text-orange-700 p-3">Give these accounts a tax line before the books can feed your return: {data.unmappedAccounts.join(', ')}</div>}
          {!data.hasPostings && <div className="rounded-lg bg-slate-50 p-3">Nothing is posted in the books for this year.</div>}
          <div className="grid sm:grid-cols-2 gap-6">
            <div><div className="label">Income by tax line</div>{data.income.map((t) => <div key={t.taxLine} className="flex justify-between py-1 border-b border-slate-50"><span>{lbl(t.taxLine)}</span><Money value={t.amount} /></div>)}</div>
            <div><div className="label">Expenses by tax line</div>{data.expenses.map((t) => <div key={t.taxLine} className="flex justify-between py-1 border-b border-slate-50"><span>{lbl(t.taxLine)}</span><Money value={t.amount} /></div>)}</div>
          </div>
          <div className="flex justify-between font-semibold text-base border-t border-slate-200 pt-3"><span>Accounting profit</span><Money value={data.accountingProfit} /></div>
          {(data.suggestedDepreciationAddBack > 0 || data.nonDeductibleExpenses > 0) && (
            <div className="text-slate-500">Consider on the return:
              {data.suggestedDepreciationAddBack > 0 && <> add back depreciation of <Money value={data.suggestedDepreciationAddBack} /> (wear-and-tear comes from the asset register);</>}
              {data.nonDeductibleExpenses > 0 && <> non-deductible expenses of <Money value={data.nonDeductibleExpenses} />.</>}</div>)}
        </div>
      )}
    </div>
  )
}
