import { useEffect, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Loader2, ArrowRight, RefreshCw, Wand2,
} from 'lucide-react'
import { api, formatNAD, extractErrorMessage } from '../../api/client'
import type {
  ApiResponse, CompanyAccountingMethodSelection, CompanyTaxReturn, CompanyTaxReturnRequest,
} from '../../types'
import { useMyCompany, CompanyHeader } from './CompanyHeader'
import clsx from 'clsx'
import toast from 'react-hot-toast'

const PERMANENT_FIELDS: [keyof CompanyTaxReturnRequest, string][] = [
  ['donationsPaid', 'Donations Paid'],
  ['donationsReceived', 'Donations Received'],
  ['fairValueAdjustmentOfInvestments', 'Fair Value Adjustment of Investments'],
  ['unrealisedForexProfitLoss', 'Unrealised Forex Profit/Loss (permanent)'],
  ['impairmentOfFixedAssets', 'Impairment of Fixed Assets'],
  ['impairmentOfInvestments', 'Impairment of Investments'],
  ['legalFees', 'Legal Fees'],
  ['dividendsReceived', 'Dividends Received'],
  ['penalties', 'Penalties'],
  ['capitalGainOnDisposalOfPPE', 'Capital Gain on Disposal of PPE'],
  ['profitOnDisposalOfIntangibleAssets', 'Profit on Disposal of Intangible Assets'],
  ['profitOnDisposalOfInvestment', 'Profit on Disposal of Investment'],
  ['loansWrittenOffOrImpaired', 'Loans Written Off or Impaired'],
]

const TIMING_FIELDS: [keyof CompanyTaxReturnRequest, string, keyof CompanyTaxReturn | null][] = [
  ['depreciation', 'Depreciation (accounting, added back)', null],
  ['unrealisedForexGainLoss', 'Unrealised Forex Gain/Loss', 'unrealisedForexGainLossReversal'],
  ['consumableStock', 'Consumable Stock', 'consumableStockReversal'],
  ['lossOnSaleOfFaIncludedInDonationsAndScrapped', 'Loss on Sale of FA (Donations/Scrapped)', null],
  ['prepaymentsMade', 'Prepayments Made', 'prepaymentsMadeReversal'],
  ['incomeReceivedInAdvance', 'Income Received in Advance', 'incomeReceivedInAdvanceReversal'],
  ['provisionForLeaveBonusVesselMaintenance', 'Provision for Leave/Bonus/Vessel Maintenance', 'provisionForLeaveBonusReversal'],
  ['provisionForDoubtfulDebts', 'Provision for Doubtful Debts', 'provisionForDoubtfulDebtsReversal'],
]

// All CompanyTaxReturnRequest fields as strings, so the form stays a controlled
// input even mid-keystroke on a negative number (e.g. typing "-" then "5") —
// signed entry is essential here since permanent/timing differences can be
// negative. Converted to/from the real request shape at the form's edges.
type ReturnFormState = { [K in keyof CompanyTaxReturnRequest]: string }

const defaultRequest = (taxYearLabel: string): CompanyTaxReturnRequest => ({
  taxYearLabel,
  yearEndDate: `${taxYearLabel}-02-28`,
  accountingProfitLoss: 0,
  donationsPaid: 0, donationsReceived: 0, fairValueAdjustmentOfInvestments: 0,
  unrealisedForexProfitLoss: 0, impairmentOfFixedAssets: 0, impairmentOfInvestments: 0,
  legalFees: 0, dividendsReceived: 0, penalties: 0, capitalGainOnDisposalOfPPE: 0,
  profitOnDisposalOfIntangibleAssets: 0, profitOnDisposalOfInvestment: 0,
  loansWrittenOffOrImpaired: 0,
  depreciation: 0, unrealisedForexGainLoss: 0, consumableStock: 0,
  lossOnSaleOfFaIncludedInDonationsAndScrapped: 0, prepaymentsMade: 0,
  incomeReceivedInAdvance: 0, provisionForLeaveBonusVesselMaintenance: 0,
  provisionForDoubtfulDebts: 0, provisionalTax1st: 0, provisionalTax2nd: 0,
})

function toFormState(source: CompanyTaxReturnRequest): ReturnFormState {
  const out = {} as ReturnFormState
  ;(Object.keys(source) as (keyof CompanyTaxReturnRequest)[]).forEach((key) => {
    out[key] = String(source[key])
  })
  return out
}

function toRequestPayload(form: ReturnFormState): CompanyTaxReturnRequest {
  const out: Record<string, string | number> = {}
  ;(Object.keys(form) as (keyof ReturnFormState)[]).forEach((key) => {
    out[key] = key === 'taxYearLabel' || key === 'yearEndDate'
      ? form[key]
      : Number(form[key]) || 0
  })
  return out as unknown as CompanyTaxReturnRequest
}

// A BUSINESS account owns exactly one company, provisioned at registration —
// this page is that account's Tax Return workspace (the Fixed Asset register
// lives at its own nav destination, FixedAssetsPage).
export default function CompanyPage() {
  const [searchParams] = useSearchParams()
  const urlTaxYear = searchParams.get('taxYear') ?? ''
  const [taxYear, setTaxYear] = useState(urlTaxYear || String(new Date().getFullYear()))
  const { data: company, isLoading: companyLoading } = useMyCompany()

  if (companyLoading) {
    return (
      <div className="flex items-center gap-2 text-slate-400 py-24 justify-center">
        <Loader2 size={18} className="animate-spin" /> <span>Loading your company…</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <CompanyHeader company={company} subtitle="Corporate tax return" />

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

      {!company ? (
        <div className="card p-12 text-center text-slate-400 space-y-2">
          <p className="font-medium">No company profile found</p>
          <p className="text-sm">Contact support if this persists on a BUSINESS account.</p>
        </div>
      ) : (
        <TaxReturnTab companyId={company.id} taxYear={taxYear} onTaxYearChange={setTaxYear} />
      )}
    </div>
  )
}

function TaxReturnTab({
  companyId, taxYear, onTaxYearChange,
}: { companyId: number; taxYear: string; onTaxYearChange: (year: string) => void }) {
  const queryClient = useQueryClient()

  const [form, setForm] = useState<ReturnFormState>(toFormState(defaultRequest(taxYear)))
  const [result, setResult] = useState<CompanyTaxReturn | null>(null)

  const { data: saved, isFetching } = useQuery({
    queryKey: ['company-tax-return', companyId, taxYear],
    queryFn: async () => {
      try {
        const res = await api.get<ApiResponse<CompanyTaxReturn>>(
          `/companies/${companyId}/tax-returns/${taxYear}`
        )
        return res.data.data
      } catch {
        return null // no saved return for this year yet
      }
    },
    enabled: !!companyId && !!taxYear,
  })

  // The Accounting page's chosen method (Bank Statement or Trial Balance) for
  // this tax year — resolved live for Bank Statement, stored for Trial Balance.
  const { data: accountingMethod } = useQuery({
    queryKey: ['accounting-method', companyId, taxYear],
    queryFn: async () => {
      const res = await api.get<ApiResponse<CompanyAccountingMethodSelection>>(
        `/companies/${companyId}/accounting-method`, { params: { taxYear } }
      )
      return res.data.data
    },
    enabled: !!companyId && !!taxYear,
  })

  useEffect(() => {
    if (saved) {
      setForm(toFormState(saved))
      setResult(saved)
    } else {
      setForm(toFormState(defaultRequest(taxYear)))
      setResult(null)
    }
  }, [saved, taxYear])

  // Prefill Accounting Profit/(Loss) from the selected method once per year —
  // only when there's no saved return yet, so a value the user already typed
  // into a blank form is never silently clobbered. A manual "Refresh" link
  // (below the field) lets them re-pull the current figure any time after.
  const prefilledForYearRef = useRef<string | null>(null)
  useEffect(() => {
    if (saved) return
    if (accountingMethod?.accountingProfitLoss == null) return
    if (prefilledForYearRef.current === taxYear) return
    prefilledForYearRef.current = taxYear
    setForm((f) => ({ ...f, accountingProfitLoss: String(accountingMethod.accountingProfitLoss) }))
  }, [saved, taxYear, accountingMethod])

  // `overrides` lets a caller (the Accounting-sync "Refresh" link) submit a
  // freshly-resolved value immediately, without waiting a render cycle for
  // setForm to land first — calcMutation.mutate({ accountingProfitLoss }) both
  // saves it and keeps the form field itself in sync via toFormState below.
  const calcMutation = useMutation({
    mutationFn: async (overrides?: Partial<ReturnFormState>) => {
      const payload = toRequestPayload({ ...form, ...overrides, taxYearLabel: taxYear })
      const res = await api.post<ApiResponse<CompanyTaxReturn>>(
        `/companies/${companyId}/tax-returns/calculate`, payload
      )
      return res.data.data
    },
    onSuccess: (data) => {
      setForm(toFormState(data))
      setResult(data)
      toast.success('Tax return calculated')
      queryClient.invalidateQueries({ queryKey: ['company-tax-return', companyId, taxYear] })
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  })

  const setField = (field: keyof ReturnFormState) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }))

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        <div className="card p-6 space-y-4">
          <h2 className="section-title">Accounting Result</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Year end date</label>
              <input className="input" type="date" value={form.yearEndDate} onChange={setField('yearEndDate')} />
            </div>
            <div>
              <label className="label">Accounting Profit/(Loss)</label>
              <input className="input" type="number" step="0.01"
                value={form.accountingProfitLoss} onChange={setField('accountingProfitLoss')} />
              <p className="text-xs text-slate-400 mt-1">
                {accountingMethod?.method ? (
                  <>
                    Synced from {accountingMethod.method === 'BANK_STATEMENT' ? 'Bank Statement' : 'Trial Balance'}
                    {accountingMethod.accountingProfitLoss != null && <> ({formatNAD(accountingMethod.accountingProfitLoss)})</>}.{' '}
                    {accountingMethod.accountingProfitLoss != null && (
                      <button
                        type="button"
                        onClick={() => {
                          const value = String(accountingMethod.accountingProfitLoss)
                          setForm((f) => ({ ...f, accountingProfitLoss: value }))
                          calcMutation.mutate({ accountingProfitLoss: value })
                        }}
                        disabled={calcMutation.isPending}
                        className="text-teal hover:underline disabled:opacity-50 disabled:no-underline inline-flex items-center gap-1"
                      >
                        {calcMutation.isPending && <RefreshCw size={11} className="animate-spin" />}
                        Refresh
                      </button>
                    )}
                    {' · '}
                    <Link to={`/accounting?taxYear=${taxYear}`} className="text-teal hover:underline">Change</Link>
                  </>
                ) : (
                  <>Get this from the <Link to={`/accounting?taxYear=${taxYear}`} className="text-teal hover:underline">Accounting</Link> page — import a bank statement or trial balance there.</>
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="card p-6 space-y-4">
          <h2 className="section-title">Permanent Differences</h2>
          <p className="text-xs text-slate-400 -mt-2">Signed as you'd enter on the working paper — never reverse in a later year.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {PERMANENT_FIELDS.map(([field, label]) => (
              <div key={field}>
                <label className="label">{label}</label>
                <input className="input" type="number" step="0.01"
                  value={form[field]} onChange={setField(field)} />
              </div>
            ))}
          </div>
        </div>

        <div className="card p-6 space-y-4">
          <h2 className="section-title">Timing Differences</h2>
          <p className="text-xs text-slate-400 -mt-2">Signed manual entries. Six of these automatically reverse next year — shown read-only in the breakdown.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {TIMING_FIELDS.map(([field, label]) => (
              <div key={field}>
                <label className="label">{label}</label>
                <input className="input" type="number" step="0.01"
                  value={form[field]} onChange={setField(field)} />
              </div>
            ))}
          </div>
        </div>

        <div className="card p-6 space-y-4">
          <h2 className="section-title">Provisional Tax Paid</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">1st Provisional Payment</label>
              <input className="input" type="number" step="0.01"
                value={form.provisionalTax1st} onChange={setField('provisionalTax1st')} />
            </div>
            <div>
              <label className="label">2nd Provisional Payment</label>
              <input className="input" type="number" step="0.01"
                value={form.provisionalTax2nd} onChange={setField('provisionalTax2nd')} />
            </div>
          </div>
        </div>

        <button
          onClick={() => { onTaxYearChange(taxYear); calcMutation.mutate({}) }}
          disabled={calcMutation.isPending}
          className="btn-primary flex items-center gap-2"
        >
          {calcMutation.isPending
            ? <><Loader2 size={15} className="animate-spin" /> Calculating…</>
            : <>Calculate &amp; Save <ArrowRight size={15} /></>}
        </button>
      </div>

      <div className="space-y-6">
        <div className="card p-6 space-y-3 sticky top-4">
          <h2 className="section-title">Breakdown ({taxYear})</h2>
          {isFetching ? (
            <div className="flex items-center gap-2 text-slate-400 py-6 justify-center">
              <Loader2 size={16} className="animate-spin" /> Loading…
            </div>
          ) : !result ? (
            <p className="text-sm text-slate-400">No saved return for this year yet. Fill in the form and click "Calculate &amp; Save".</p>
          ) : (
            <>
              <BreakdownRow label="Accounting Profit/(Loss)" value={result.accountingProfitLoss} />
              <BreakdownRow label="Permanent differences" value={result.permanentDifferencesTotal} />
              <BreakdownRow label="Timing differences" value={result.timingDifferencesTotal} />
              <div className="border-t border-slate-100 my-1" />
              <BreakdownRow label="Taxable income/(loss)" value={result.taxableIncome} bold />
              <BreakdownRow label="Assessed loss b/fwd" value={result.assessedLossBroughtForward} negative />
              <BreakdownRow label="Assessed loss used" value={result.assessedLossUsed} negative />
              <div className="border-t border-slate-100 my-1" />
              <BreakdownRow label="Taxable profit/(loss)" value={result.taxableProfit} bold />
              <BreakdownRow label={`Tax rate (${(result.taxRate * 100).toFixed(0)}%)`} value={result.taxPayable} bold />
              <div className="border-t border-slate-100 my-1" />
              <BreakdownRow label="Provisional tax paid" value={result.provisionalTax1st + result.provisionalTax2nd} negative />
              <BreakdownRow
                label={result.refundOrTopUp < 0 ? 'Refund due' : 'Top-up payment due'}
                value={Math.abs(result.refundOrTopUp)}
                bold
                accent
              />

              {result.assessedLossCarriedForwardOut > 0 && (
                <div className="badge-orange mt-2">
                  {formatNAD(result.assessedLossCarriedForwardOut)} assessed loss carried forward
                </div>
              )}
            </>
          )}
        </div>

        {result && (
          <Link
            to={`/companies/itas?taxYear=${taxYear}`}
            className="btn-teal w-full flex items-center justify-center gap-2 text-sm"
          >
            <Wand2 size={15} />
            Pre-fill ITAS Return
          </Link>
        )}

        {result && (
          <div className="card p-6 space-y-3">
            <h2 className="section-title">From the Asset Register</h2>
            <BreakdownRow label="Wear &amp; Tear" value={result.wearAndTearTotal} negative small />
            <BreakdownRow label="Recoupment" value={result.recoupmentTotal} small />
            <BreakdownRow label="Scrapping Allowance" value={result.scrappingAllowanceTotal} negative small />
            <BreakdownRow label="Profit on Disposal (reversal)" value={result.accountingProfitOnDisposalTotal} negative small />
          </div>
        )}

        {result && (
          <div className="card p-6 space-y-3">
            <h2 className="section-title">Reversed from Prior Year</h2>
            {TIMING_FIELDS.filter(([, , reversalKey]) => reversalKey).map(([field, label, reversalKey]) => (
              <BreakdownRow key={field} label={label} value={result[reversalKey as keyof CompanyTaxReturn] as number} small />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function BreakdownRow({
  label, value, bold, negative, accent, small,
}: { label: string; value: number; bold?: boolean; negative?: boolean; accent?: boolean; small?: boolean }) {
  return (
    <div className={clsx('flex items-center justify-between', small ? 'text-xs' : 'text-sm')}>
      <span className={clsx('text-slate-500', bold && 'font-medium text-navy')}>{label}</span>
      <span className={clsx(
        bold ? 'font-display font-semibold' : 'font-medium',
        accent ? 'text-teal-dark' : 'text-navy',
      )}>
        {negative && value !== 0 ? '−' : ''}{formatNAD(Math.abs(value))}
      </span>
    </div>
  )
}
