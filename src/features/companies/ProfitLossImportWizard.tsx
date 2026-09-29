import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Upload, RefreshCw, Check, X } from 'lucide-react'
import { api, formatNAD, extractErrorMessage } from '../../api/client'
import type {
  ApiResponse, TaxLine, TrialBalanceAccountLine,
  TrialBalanceCalculateResponse, TrialBalanceImportResponse,
} from '../../types'
import toast from 'react-hot-toast'

// Shared with AccountingPage.tsx's Bank Statement section, which classifies
// with the same TaxLine vocabulary.
export const TAX_LINES: TaxLine[] = [
  'TRADING_INCOME', 'RENTAL_INCOME', 'INTEREST_INCOME', 'OTHER_INCOME',
  'COST_OF_SALES', 'SALARIES_AND_WAGES', 'RENT_EXPENSE',
  'REPAIRS_AND_MAINTENANCE', 'VEHICLE_EXPENSES', 'TRAVEL_EXPENSES',
  'PROFESSIONAL_FEES', 'INSURANCE', 'TELECOMMUNICATIONS', 'BANK_CHARGES',
  'DEPRECIATION', 'OTHER_DEDUCTIBLE_EXPENSE',
  'DRAWINGS', 'CAPITAL_EXPENDITURE', 'NON_DEDUCTIBLE_EXPENSE', 'UNMAPPED',
]

interface ReviewLine extends TrialBalanceAccountLine {
  taxLine: TaxLine
}

// A Trial Balance export is one on-ramp to a company's accounting
// profit/(loss) — a bank statement is the other, but that path is now
// persisted and browsable by month on the Accounting page's Bank Statement
// section (see CompanyTransactionController) rather than a one-shot
// calculation here. Trial Balance stays stateless: it's a snapshot of
// account balances, not a list of dated transactions, so there's nothing to
// browse.
export default function ProfitLossImportWizard({
  taxYear, onApply, onClose,
}: {
  taxYear: string
  onApply: (accountingProfitLoss: number) => void
  onClose: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<'upload' | 'review'>('upload')
  const [lines, setLines] = useState<ReviewLine[]>([])

  const importMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('taxYear', taxYear)
      const res = await api.post<ApiResponse<TrialBalanceImportResponse>>('/trial-balance/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return res.data.data
    },
    onSuccess: (data) => {
      setLines(data.accounts.map((a) => ({ ...a, taxLine: a.suggestedLine })))
      setStep('review')
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  })

  const calcMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<ApiResponse<TrialBalanceCalculateResponse>>('/trial-balance/calculate', {
        taxYear,
        accounts: lines.map((l) => ({
          accountCode: l.accountCode,
          accountName: l.accountName,
          debit: l.debit,
          credit: l.credit,
          taxLine: l.taxLine,
        })),
      })
      return res.data.data
    },
    onSuccess: (data) => {
      onApply(data.accountingProfitLoss)
      toast.success(`Accounting profit/(loss): ${formatNAD(data.accountingProfitLoss)}`)
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  })

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) importMutation.mutate(file)
    if (fileRef.current) fileRef.current.value = ''
  }

  const updateLine = (index: number, taxLine: string) => {
    setLines((prev) => prev.map((l, i) => i === index ? { ...l, taxLine: taxLine as TaxLine } : l))
  }

  const unmappedCount = lines.filter((l) => l.taxLine === 'UNMAPPED').length

  return (
    <div className="card p-6 border border-slate-200 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-semibold text-navy">Import Trial Balance</h2>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
          <X size={16} />
        </button>
      </div>

      {step === 'upload' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-500">
            Upload a CSV Trial Balance export (Account Code, Account Name, Debit, Credit).
          </p>
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleFile} />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={importMutation.isPending}
            className="btn-primary flex items-center gap-2"
          >
            {importMutation.isPending
              ? <><RefreshCw size={15} className="animate-spin" /> Importing…</>
              : <><Upload size={15} /> Upload CSV</>}
          </button>
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-400">
            {lines.length} lines · {unmappedCount > 0 ? `${unmappedCount} need a mapping` : 'all mapped'}
          </p>

          <div className="overflow-x-auto border border-slate-100 rounded-lg">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="table-header text-left">Line</th>
                  <th className="table-header text-right">Amount</th>
                  <th className="table-header text-left">Tax Line</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="table-cell text-navy">{line.accountName}</td>
                    <td className="table-cell text-right font-mono text-xs text-slate-500">
                      {formatNAD(Math.max(line.debit, line.credit))}
                    </td>
                    <td className="table-cell">
                      <select
                        value={line.taxLine}
                        onChange={(e) => updateLine(i, e.target.value)}
                        className="input text-xs py-1.5 w-full"
                      >
                        {TAX_LINES.map((tl) => (
                          <option key={tl} value={tl}>{tl.replace(/_/g, ' ')}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex gap-3">
            <button onClick={() => setStep('upload')} className="btn-outline">← Back</button>
            <button
              onClick={() => calcMutation.mutate()}
              disabled={calcMutation.isPending}
              className="btn-teal flex items-center gap-2"
            >
              {calcMutation.isPending
                ? <><RefreshCw size={15} className="animate-spin" /> Calculating…</>
                : <><Check size={15} /> Use this Profit/(Loss)</>}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
