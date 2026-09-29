import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Building2, Loader2, Upload, RefreshCw, Trash2, ChevronLeft, Pencil, X, Check,
  TrendingUp, TrendingDown, Scale, ArrowRight, Landmark, FileSpreadsheet,
  SlidersHorizontal, Search, AlertCircle,
} from 'lucide-react'
import { api, formatNAD, extractErrorMessage } from '../../api/client'
import type {
  ApiResponse, CompanyAccountingMethodSelection, CompanyTransaction, CompanyTransactionSummary, TaxLine,
} from '../../types'
import { useMyCompany, CompanyHeader } from './CompanyHeader'
import ProfitLossImportWizard, { TAX_LINES } from './ProfitLossImportWizard'
import clsx from 'clsx'
import toast from 'react-hot-toast'

type AccountingMethod = 'BANK_STATEMENT' | 'TRIAL_BALANCE'

export default function AccountingPage() {
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const { data: company, isLoading: companyLoading } = useMyCompany()

  const urlTaxYear = searchParams.get('taxYear') ?? ''
  const [taxYear, setTaxYear] = useState(urlTaxYear || String(new Date().getFullYear()))
  // "Change import method" forces the picker back open even though a choice is
  // already on record for this year — cleared whenever the year changes, so a
  // freshly-selected year always shows its own persisted choice first.
  const [overrideToPicker, setOverrideToPicker] = useState(false)
  useEffect(() => setOverrideToPicker(false), [taxYear])

  const companyId = company?.id

  const { data: selection, isLoading: selectionLoading } = useQuery({
    queryKey: ['accounting-method', companyId, taxYear],
    queryFn: async () => {
      const res = await api.get<ApiResponse<CompanyAccountingMethodSelection>>(
        `/companies/${companyId}/accounting-method`, { params: { taxYear } }
      )
      return res.data.data
    },
    enabled: !!companyId && !!taxYear,
  })

  const selectMethodMutation = useMutation({
    mutationFn: async (body: { method: AccountingMethod; accountingProfitLoss?: number }) => {
      const res = await api.put<ApiResponse<CompanyAccountingMethodSelection>>(
        `/companies/${companyId}/accounting-method`, { taxYear, ...body }
      )
      return res.data.data
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['accounting-method', companyId, taxYear], data)
      setOverrideToPicker(false)
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  })

  if (companyLoading) {
    return (
      <div className="flex items-center gap-2 text-slate-400 py-24 justify-center">
        <Loader2 size={18} className="animate-spin" /> <span>Loading your company…</span>
      </div>
    )
  }

  const showPicker = overrideToPicker || (!selectionLoading && !selection?.method)

  return (
    <div className="space-y-6">
      <CompanyHeader company={company} subtitle="Import and classify your accounting records" />

      {!company || !companyId ? (
        <div className="card p-12 text-center text-slate-400 space-y-2">
          <Building2 size={32} className="mx-auto text-slate-300" />
          <p className="font-medium">No company profile found</p>
          <p className="text-sm">Contact support if this persists on a BUSINESS account.</p>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-end">
            <div className="flex items-center gap-2">
              <label className="text-sm text-slate-500">Tax year</label>
              <input
                className="input w-28"
                type="text"
                value={taxYear}
                onChange={(e) => setTaxYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            </div>
          </div>

          {selectionLoading ? (
            <div className="card p-12 flex items-center justify-center">
              <Loader2 size={18} className="animate-spin text-slate-400" />
            </div>
          ) : showPicker ? (
            <MethodPicker
              saving={selectMethodMutation.isPending}
              onChoose={(method) => selectMethodMutation.mutate({ method })}
            />
          ) : (
            <div className="space-y-4">
              <button
                onClick={() => setOverrideToPicker(true)}
                className="flex items-center gap-1 text-sm text-slate-500 hover:text-navy transition-colors"
              >
                <ChevronLeft size={15} /> Change import method
              </button>
              {selection?.method === 'BANK_STATEMENT'
                ? <BankStatementSection companyId={companyId} taxYear={taxYear} />
                : (
                  <TrialBalanceSection
                    taxYear={taxYear}
                    storedFigure={selection?.method === 'TRIAL_BALANCE' ? selection.accountingProfitLoss : null}
                    onCalculated={(accountingProfitLoss) =>
                      selectMethodMutation.mutate({ method: 'TRIAL_BALANCE', accountingProfitLoss })}
                  />
                )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function MethodPicker({
  onChoose, saving,
}: { onChoose: (method: AccountingMethod) => void; saving: boolean }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">
        Choose how to bring in your accounting figures for this tax year. Whichever you pick will
        feed the Accounting Profit/(Loss) on your Tax Return.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <MethodCard
          icon={Landmark}
          title="Import Bank Statement"
          description="Upload a bank statement CSV — transactions are classified and browsable by month."
          disabled={saving}
          onClick={() => onChoose('BANK_STATEMENT')}
        />
        <MethodCard
          icon={FileSpreadsheet}
          title="Import Trial Balance"
          description="Upload a Trial Balance export — account balances are mapped to tax lines."
          disabled={saving}
          onClick={() => onChoose('TRIAL_BALANCE')}
        />
      </div>
    </div>
  )
}

function MethodCard({
  icon: Icon, title, description, onClick, disabled,
}: { icon: React.ElementType; title: string; description: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        'card p-6 text-left space-y-2 border border-slate-200',
        'hover:border-teal hover:shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed'
      )}
    >
      <Icon size={22} className="text-teal" />
      <h3 className="font-display font-semibold text-navy">{title}</h3>
      <p className="text-sm text-slate-500">{description}</p>
    </button>
  )
}

function monthKey(dateStr: string): string {
  return dateStr.substring(0, 7)
}

function monthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleDateString('en-NA', { month: 'short', year: 'numeric' })
}

// ─── Inline TaxLine editor (mirrors the individual Transactions page's CategoryCell) ──

function TaxLineCell({
  transaction, onSave,
}: {
  transaction: CompanyTransaction
  onSave: (id: number, taxLine: TaxLine) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<TaxLine>(transaction.taxLine)
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (selected === transaction.taxLine) {
      setEditing(false)
      return
    }
    setSaving(true)
    try {
      await onSave(transaction.id, selected)
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    return (
      <div className="flex items-center gap-1.5">
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value as TaxLine)}
          className="input text-xs py-1 flex-1"
          autoFocus
        >
          {TAX_LINES.map((tl) => (
            <option key={tl} value={tl}>{tl.replace(/_/g, ' ')}</option>
          ))}
        </select>
        <button
          onClick={handleSave}
          disabled={saving}
          className="w-6 h-6 rounded bg-teal text-white flex items-center justify-center hover:bg-teal-light transition-colors"
        >
          {saving ? <RefreshCw size={10} className="animate-spin" /> : <Check size={10} />}
        </button>
        <button
          onClick={() => { setEditing(false); setSelected(transaction.taxLine) }}
          className="w-6 h-6 rounded bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 transition-colors"
        >
          <X size={10} />
        </button>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-1.5 group">
      <span className={clsx('text-xs px-2 py-0.5 rounded-full', transaction.taxLine === 'UNMAPPED' ? 'badge-gray' : 'badge-blue')}>
        {transaction.taxLine.replace(/_/g, ' ')}
      </span>
      <button
        onClick={() => setEditing(true)}
        className="w-6 h-6 rounded text-slate-400 hover:text-navy hover:bg-slate-100 flex items-center justify-center transition-colors"
        title="Change tax line"
      >
        <Pencil size={12} />
      </button>
    </div>
  )
}

// ─── Transaction row with inline delete confirm ────────────────────────────────

const COLS = {
  checkbox:    'w-10  shrink-0',
  date:        'w-32  shrink-0',
  description: 'flex-1 min-w-[16rem]',
  taxLine:     'w-56  shrink-0',
  amount:      'w-28  shrink-0',
  type:        'w-20  shrink-0',
  actions:     'w-16  shrink-0',
}

function TransactionRow({
  tx, selected, onToggle, onSave, onDelete,
}: {
  tx: CompanyTransaction
  selected: boolean
  onToggle: (id: number) => void
  onSave: (id: number, taxLine: TaxLine) => Promise<void>
  onDelete: (id: number) => Promise<void>
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await onDelete(tx.id)
    } finally {
      setDeleting(false)
      setConfirming(false)
    }
  }

  return (
    <tr className={clsx('flex w-full transition-colors', selected ? 'bg-teal/5' : 'hover:bg-slate-50')}>
      <td className={clsx('table-cell', COLS.checkbox)}>
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggle(tx.id)}
          className="w-3.5 h-3.5 accent-teal cursor-pointer"
        />
      </td>
      <td className={clsx('table-cell text-slate-500 text-xs whitespace-nowrap', COLS.date)}>
        {new Date(tx.transactionDate).toLocaleDateString('en-NA', { day: '2-digit', month: 'short', year: 'numeric' })}
      </td>
      <td className={clsx('table-cell', COLS.description)}>
        <span className="truncate block text-navy">{tx.description}</span>
      </td>
      <td className={clsx('table-cell', COLS.taxLine)}>
        <TaxLineCell transaction={tx} onSave={onSave} />
      </td>
      <td className={clsx('table-cell text-right whitespace-nowrap', COLS.amount)}>
        <span className={clsx('font-mono text-sm font-medium', tx.transactionType === 'CREDIT' ? 'text-teal-dark' : 'text-slate-700')}>
          {tx.transactionType === 'CREDIT' ? '+' : '-'}{formatNAD(Math.abs(tx.amount))}
        </span>
      </td>
      <td className={clsx('table-cell', COLS.type)}>
        {tx.transactionType === 'CREDIT' ? (
          <span className="flex items-center gap-1 text-teal-dark text-xs"><TrendingUp size={12} /> Credit</span>
        ) : (
          <span className="flex items-center gap-1 text-slate-400 text-xs"><TrendingDown size={12} /> Debit</span>
        )}
      </td>
      <td className={clsx('table-cell', COLS.actions)}>
        {confirming ? (
          <div className="flex items-center gap-1">
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="w-6 h-6 rounded bg-coral text-white flex items-center justify-center hover:bg-red-600 transition-colors"
            >
              {deleting ? <RefreshCw size={11} className="animate-spin" /> : <Check size={11} />}
            </button>
            <button
              onClick={() => setConfirming(false)}
              className="w-6 h-6 rounded bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 transition-colors"
            >
              <X size={11} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            className="w-7 h-7 rounded text-slate-400 hover:text-coral hover:bg-red-50 flex items-center justify-center transition-colors"
            title="Remove transaction"
          >
            <Trash2 size={14} />
          </button>
        )}
      </td>
    </tr>
  )
}

function BankStatementSection({ companyId, taxYear }: { companyId: number; taxYear: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const selectAllRef = useRef<HTMLInputElement>(null)

  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set())
  const [bulkTaxLine, setBulkTaxLine] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [filterText, setFilterText] = useState('')
  const [filterTaxLine, setFilterTaxLine] = useState('')
  const [filterType, setFilterType] = useState<'ALL' | 'CREDIT' | 'DEBIT'>('ALL')
  const [filterDateFrom, setFilterDateFrom] = useState('')
  const [filterDateTo, setFilterDateTo] = useState('')
  const [filterAmtMin, setFilterAmtMin] = useState('')
  const [filterAmtMax, setFilterAmtMax] = useState('')
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)

  const clearFilters = () => {
    setFilterText(''); setFilterTaxLine(''); setFilterType('ALL')
    setFilterDateFrom(''); setFilterDateTo('')
    setFilterAmtMin(''); setFilterAmtMax('')
  }
  const activeFilterCount = [
    filterText, filterTaxLine, filterType !== 'ALL',
    filterDateFrom, filterDateTo, filterAmtMin, filterAmtMax,
  ].filter(Boolean).length

  const { data: transactions = [], isLoading } = useQuery({
    queryKey: ['company-transactions', companyId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<CompanyTransaction[]>>(`/companies/${companyId}/transactions`)
      return res.data.data
    },
  })

  const { data: summary } = useQuery({
    queryKey: ['company-transactions-summary', companyId],
    queryFn: async () => {
      const res = await api.get<ApiResponse<CompanyTransactionSummary>>(
        `/companies/${companyId}/transactions/summary`
      )
      return res.data.data
    },
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['company-transactions', companyId] })
    queryClient.invalidateQueries({ queryKey: ['company-transactions-summary', companyId] })
  }

  const importMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData()
      formData.append('file', file)
      const res = await api.post<ApiResponse<CompanyTransaction[]>>(
        `/companies/${companyId}/transactions`, formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      )
      return res.data.data
    },
    onSuccess: (saved) => {
      toast.success(`${saved.length} transactions imported`)
      invalidate()
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  })

  const updateTaxLineMutation = useCallback(async (id: number, taxLine: TaxLine) => {
    await api.patch(`/companies/${companyId}/transactions/${id}/tax-line`, { taxLine })
    queryClient.invalidateQueries({ queryKey: ['company-transactions', companyId] })
    queryClient.invalidateQueries({ queryKey: ['company-transactions-summary', companyId] })
    toast.success('Tax line updated')
  }, [companyId, queryClient])

  const deleteTransaction = useCallback(async (id: number) => {
    await api.delete(`/companies/${companyId}/transactions/${id}`)
    queryClient.invalidateQueries({ queryKey: ['company-transactions', companyId] })
    queryClient.invalidateQueries({ queryKey: ['company-transactions-summary', companyId] })
    toast.success('Transaction removed')
  }, [companyId, queryClient])

  const bulkTaxLineMutation = useMutation({
    mutationFn: async () => {
      await api.patch(`/companies/${companyId}/transactions/tax-line`, {
        ids: [...selectedIds],
        taxLine: bulkTaxLine,
      })
    },
    onSuccess: () => {
      toast.success(`${selectedIds.size} transactions updated`)
      setSelectedIds(new Set())
      setBulkTaxLine('')
      invalidate()
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  })

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) importMutation.mutate(file)
    if (fileRef.current) fileRef.current.value = ''
  }

  const toggleSelected = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const toggleAll = useCallback((ids: number[], checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) ids.forEach((id) => next.add(id))
      else ids.forEach((id) => next.delete(id))
      return next
    })
  }, [])

  // Filtered set (everything except the month tab) — month tabs are derived from
  // this, so narrowing a filter also narrows which months even show up.
  const filtered = useMemo(() => transactions
    .filter((t) => !filterText || t.description.toLowerCase().includes(filterText.toLowerCase()))
    .filter((t) => !filterTaxLine || t.taxLine === filterTaxLine)
    .filter((t) => filterType === 'ALL' || t.transactionType === filterType)
    .filter((t) => !filterDateFrom || t.transactionDate >= filterDateFrom)
    .filter((t) => !filterDateTo   || t.transactionDate <= filterDateTo)
    .filter((t) => !filterAmtMin   || Math.abs(t.amount) >= parseFloat(filterAmtMin))
    .filter((t) => !filterAmtMax   || Math.abs(t.amount) <= parseFloat(filterAmtMax)),
  [transactions, filterText, filterTaxLine, filterType, filterDateFrom, filterDateTo, filterAmtMin, filterAmtMax])

  // Oldest to youngest, left to right.
  const months = useMemo(() => [...new Set(filtered.map((t) => monthKey(t.transactionDate)))]
    .sort(), [filtered])

  // Default to the most recent month so an account with a long history doesn't
  // render everything unbounded into one table.
  const effectiveMonth = (selectedMonth && months.includes(selectedMonth))
    ? selectedMonth : (months[months.length - 1] ?? null)

  const visible = useMemo(() => (
    effectiveMonth ? filtered.filter((t) => monthKey(t.transactionDate) === effectiveMonth) : filtered
  ), [filtered, effectiveMonth])

  const allIds        = filtered.map((t) => t.id)
  const selectedCount = allIds.filter((id) => selectedIds.has(id)).length
  const allSelected    = selectedCount === allIds.length && allIds.length > 0
  const someSelected   = selectedCount > 0 && !allSelected

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected
  }, [someSelected])

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Landmark size={18} className="text-teal" />
          <h2 className="section-title mb-0">Bank Statement</h2>
        </div>
        <div className="flex items-center gap-2">
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFile} />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={importMutation.isPending}
            className="btn-outline flex items-center gap-2 text-sm py-2"
          >
            {importMutation.isPending
              ? <><RefreshCw size={14} className="animate-spin" /> Importing…</>
              : <><Upload size={14} /> Import Bank Statement</>}
          </button>
        </div>
      </div>

      {summary && summary.totalTransactions > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <SummaryStat icon={TrendingUp} label="Total Income" value={summary.totalIncome} color="text-emerald-600" />
          <SummaryStat icon={TrendingDown} label="Total Expenses" value={summary.totalExpenses} color="text-red-500" />
          <SummaryStat icon={Scale} label="Accounting Profit/(Loss)" value={summary.accountingProfitLoss} color="text-navy" />
        </div>
      )}

      {summary && summary.totalTransactions > 0 && (
        <button
          onClick={() => navigate(`/returns?taxYear=${taxYear}`)}
          className="btn-teal flex items-center gap-2 text-sm"
        >
          Go to my Tax Return <ArrowRight size={14} />
        </button>
      )}

      {transactions.length > 0 && (
        <div className="card p-3 flex items-center gap-3 flex-wrap">
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={clsx(
              'btn-outline flex items-center gap-2 text-sm py-2 relative',
              showFilters && 'bg-navy/5 text-navy border-navy/30'
            )}
          >
            <SlidersHorizontal size={14} />
            Filters
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-teal text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                {activeFilterCount}
              </span>
            )}
          </button>
          <div className="flex items-center gap-3 ml-auto text-sm text-slate-500">
            {summary && summary.unmappedCount > 0 && (
              <span className="flex items-center gap-1.5 text-amber-500">
                <AlertCircle size={13} /> {summary.unmappedCount} unmapped
              </span>
            )}
            <span>{filtered.length}{activeFilterCount > 0 ? ` of ${transactions.length}` : ''} total</span>
          </div>
        </div>
      )}

      {showFilters && (
        <div className="card p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px]">
              <p className="text-xs font-medium text-slate-500 mb-1">Description</p>
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search descriptions…"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  className="input pl-8 text-sm w-full"
                />
              </div>
            </div>

            <div className="min-w-[180px]">
              <p className="text-xs font-medium text-slate-500 mb-1">Tax Line</p>
              <select
                value={filterTaxLine}
                onChange={(e) => setFilterTaxLine(e.target.value)}
                className="input text-sm w-full"
              >
                <option value="">All tax lines</option>
                {TAX_LINES.map((tl) => (
                  <option key={tl} value={tl}>{tl.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Type</p>
              <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs font-medium">
                {(['ALL', 'CREDIT', 'DEBIT'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setFilterType(t)}
                    className={clsx('px-3 py-2 transition-colors', filterType === t ? 'bg-navy text-white' : 'bg-white text-slate-500 hover:bg-slate-50')}
                  >
                    {t === 'ALL' ? 'All' : t === 'CREDIT' ? 'Credit' : 'Debit'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">From date</p>
              <input type="date" value={filterDateFrom} onChange={(e) => setFilterDateFrom(e.target.value)} className="input text-sm" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">To date</p>
              <input type="date" value={filterDateTo} onChange={(e) => setFilterDateTo(e.target.value)} className="input text-sm" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Min amount (N$)</p>
              <input type="number" placeholder="0" min="0" value={filterAmtMin} onChange={(e) => setFilterAmtMin(e.target.value)} className="input text-sm w-28" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 mb-1">Max amount (N$)</p>
              <input type="number" placeholder="∞" min="0" value={filterAmtMax} onChange={(e) => setFilterAmtMax(e.target.value)} className="input text-sm w-28" />
            </div>

            {activeFilterCount > 0 && (
              <button onClick={clearFilters} className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-navy transition-colors pb-0.5">
                <X size={14} /> Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="card p-12 flex items-center justify-center">
          <Loader2 size={18} className="animate-spin text-slate-400" />
        </div>
      ) : transactions.length === 0 ? (
        <div className="card p-10 text-center text-slate-400 space-y-1">
          <Landmark size={28} className="mx-auto text-slate-300" />
          <p className="text-sm">No bank statement imported yet.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-10 text-center text-slate-400 space-y-1">
          <SlidersHorizontal size={28} className="mx-auto text-slate-300" />
          <p className="text-sm">No matching transactions</p>
          {activeFilterCount > 0 && (
            <button onClick={clearFilters} className="text-xs text-teal hover:underline">Clear all filters</button>
          )}
        </div>
      ) : (
        <div className="card overflow-hidden">
          {months.length > 1 && (
            <div className="flex items-center gap-1 px-4 py-2.5 border-b border-slate-100 overflow-x-auto">
              {months.map((m) => {
                const count = filtered.filter((t) => monthKey(t.transactionDate) === m).length
                return (
                  <button
                    key={m}
                    onClick={() => setSelectedMonth(m)}
                    className={clsx(
                      'px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors',
                      effectiveMonth === m ? 'bg-navy text-white' : 'text-slate-500 hover:bg-slate-100',
                    )}
                  >
                    {monthLabel(m)}
                    <span className="ml-1 opacity-60">({count})</span>
                  </button>
                )
              })}
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full grid">
              <thead className="grid">
                <tr className="flex w-full bg-slate-50 border-b border-slate-100">
                  <th className={clsx('table-header', COLS.checkbox)}>
                    <input
                      type="checkbox"
                      ref={selectAllRef}
                      checked={allSelected}
                      onChange={(e) => toggleAll(allIds, e.target.checked)}
                      className="w-3.5 h-3.5 accent-teal cursor-pointer"
                    />
                  </th>
                  <th className={clsx('table-header text-left', COLS.date)}>Date</th>
                  <th className={clsx('table-header text-left', COLS.description)}>Description</th>
                  <th className={clsx('table-header text-left', COLS.taxLine)}>Tax Line</th>
                  <th className={clsx('table-header text-right', COLS.amount)}>Amount</th>
                  <th className={clsx('table-header text-left', COLS.type)}>Type</th>
                  <th className={clsx('table-header', COLS.actions)} />
                </tr>
              </thead>
              <tbody className="grid">
                {visible.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    tx={tx}
                    selected={selectedIds.has(tx.id)}
                    onToggle={toggleSelected}
                    onSave={updateTaxLineMutation}
                    onDelete={deleteTransaction}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3
                        bg-navy text-white rounded-xl shadow-2xl px-4 py-3 border border-white/10">
          <span className="text-sm font-medium whitespace-nowrap">{selectedIds.size} selected</span>
          <div className="h-4 w-px bg-white/20" />
          <select
            value={bulkTaxLine}
            onChange={(e) => setBulkTaxLine(e.target.value)}
            className="text-sm bg-white/10 text-white rounded-md px-2 py-1.5 border border-white/20
                       focus:outline-none focus:ring-1 focus:ring-white/40 min-w-[180px]"
          >
            <option value="">— Pick tax line —</option>
            {TAX_LINES.map((tl) => (
              <option key={tl} value={tl}>{tl.replace(/_/g, ' ')}</option>
            ))}
          </select>
          <button
            onClick={() => bulkTaxLineMutation.mutate()}
            disabled={!bulkTaxLine || bulkTaxLineMutation.isPending}
            className="bg-teal hover:bg-teal-dark disabled:opacity-40 text-white text-sm font-medium
                       px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap disabled:cursor-not-allowed"
          >
            {bulkTaxLineMutation.isPending ? 'Applying…' : `Apply to ${selectedIds.size}`}
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
          >
            <X size={12} />
          </button>
        </div>
      )}
    </div>
  )
}

function SummaryStat({
  icon: Icon, label, value, color,
}: { icon: React.ElementType; label: string; value: number; color: string }) {
  return (
    <div className="bg-slate-50 rounded-lg p-4 flex items-center gap-3">
      <Icon size={18} className={color} />
      <div>
        <p className="text-xs text-slate-400">{label}</p>
        <p className={`font-display font-semibold ${color}`}>{formatNAD(value)}</p>
      </div>
    </div>
  )
}

function TrialBalanceSection({
  taxYear, storedFigure, onCalculated,
}: { taxYear: string; storedFigure: number | null; onCalculated: (accountingProfitLoss: number) => void }) {
  const navigate = useNavigate()
  const [showWizard, setShowWizard] = useState(false)

  if (showWizard) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet size={18} className="text-teal" />
          <h2 className="section-title mb-0">Trial Balance</h2>
        </div>
        <ProfitLossImportWizard
          taxYear={taxYear}
          onApply={(accountingProfitLoss) => {
            onCalculated(accountingProfitLoss)
            setShowWizard(false)
          }}
          onClose={() => setShowWizard(false)}
        />
      </div>
    )
  }

  return (
    <div className="card p-6 space-y-4">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet size={18} className="text-teal" />
          <h2 className="section-title mb-0">Trial Balance</h2>
        </div>
        <button onClick={() => setShowWizard(true)} className="btn-outline flex items-center gap-2 text-sm py-2">
          <Upload size={14} /> {storedFigure !== null ? 'Re-import Trial Balance' : 'Import Trial Balance'}
        </button>
      </div>

      {storedFigure !== null ? (
        <>
          <div className="bg-slate-50 rounded-lg p-4 flex items-center gap-3 max-w-xs">
            <Scale size={18} className="text-navy" />
            <div>
              <p className="text-xs text-slate-400">Accounting Profit/(Loss)</p>
              <p className="font-display font-semibold text-navy">{formatNAD(storedFigure)}</p>
            </div>
          </div>
          <button
            onClick={() => navigate(`/returns?taxYear=${taxYear}`)}
            className="btn-teal flex items-center gap-2 text-sm"
          >
            Go to my Tax Return <ArrowRight size={14} />
          </button>
        </>
      ) : (
        <p className="text-sm text-slate-400">
          Upload a CSV Trial Balance export to get your accounting profit/(loss) from account balances.
        </p>
      )}
    </div>
  )
}
