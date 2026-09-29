import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Shield, Eye, EyeOff, Loader2, CheckCircle2, ExternalLink } from 'lucide-react'
import { apiLong, extractErrorMessage } from '../../api/client'
import type { ItasPreFillResponse } from '../../types'
import { useMyCompany } from './CompanyHeader'

export default function CompanyItasPreFillPage() {
  const [searchParams] = useSearchParams()
  const taxYearLabel = searchParams.get('taxYear') ?? String(new Date().getFullYear())
  const { data: company } = useMyCompany()

  const [tin, setTin] = useState(company?.tin ?? '')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ItasPreFillResponse | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!company) return
    setLoading(true)
    setError('')

    try {
      const res = await apiLong.post<ItasPreFillResponse>(
        `/companies/${company.id}/itas/prefill`,
        { itasTin: tin.trim(), itasPassword: password, taxYearLabel }
      )
      setResult(res.data)
      setPassword('')
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setPassword('')
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="page-title">Pre-fill ITAS Return</h1>
        <p className="page-subtitle">
          Automatically fill Schedule 14 (Trade) of your {taxYearLabel} Company/CC return in ITAS and save as draft
        </p>
      </div>

      {!result ? (
        <>
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex gap-3">
            <Shield size={18} className="text-blue-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-blue-700">
                Your credentials are secure
              </div>
              <div className="text-xs text-blue-600 mt-0.5 leading-relaxed">
                TaxFuse uses your ITAS credentials only to fill in the form on your behalf.
                They are never stored, logged, or shared. You review and submit yourself.
              </div>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-3">
            <CheckCircle2 size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-amber-800">
                Only Schedule 14 (Trade) is pre-filled
              </div>
              <div className="text-xs text-amber-700 mt-0.5 leading-relaxed">
                ITAS's Company/CC return has ~34 schedules. TaxFuse fills the one that maps to
                your saved Tax Return figures — your net accounting profit/(loss) plus your
                permanent and timing adjustments. Business Activities, Turnover Size,
                interest/dividends, capital allowances, capital gains, and every other schedule
                still need to be completed manually in ITAS.
              </div>
            </div>
          </div>

          <div className="card p-6">
            <h2 className="section-title">Enter your ITAS credentials</h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">ITAS TIN (Tax Identification Number)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. 12345678"
                  value={tin}
                  onChange={(e) => setTin(e.target.value.replace(/\D/g, ''))}
                  maxLength={11}
                  pattern="\d{8,11}"
                  required
                />
                <p className="text-xs text-slate-400 mt-1">8–11 digits</p>
              </div>

              <div>
                <label className="label">ITAS Password</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    className="input pr-10"
                    placeholder="Your ITAS password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2
                               text-slate-400 hover:text-slate-600"
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3
                                text-sm text-red-600">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !company}
                className="btn-teal w-full flex items-center justify-center gap-2 py-3"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Filling in your return… (this may take 1–2 minutes)
                  </>
                ) : (
                  'Pre-fill My ITAS Return'
                )}
              </button>
            </form>
          </div>

          <div className="card p-5">
            <h2 className="section-title">What TaxFuse will fill in</h2>
            <ul className="space-y-2">
              {[
                'Schedule 14 — Other trading income or Other Expenditure (your net accounting profit/(loss))',
                'Schedule 14 — Adjustment slot 1: total of your non-zero permanent differences',
                'Schedule 14 — Adjustment slot 2: total of your non-zero timing differences',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-sm text-slate-600">
                  <CheckCircle2 size={15} className="text-teal shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
            <p className="text-xs text-slate-400 mt-3">
              The return is saved as a draft in ITAS. You review and submit yourself.
            </p>
          </div>
        </>
      ) : (
        <div className="space-y-5">
          <div className="bg-teal/5 border border-teal/30 rounded-xl p-4 flex gap-3">
            <CheckCircle2 size={18} className="text-teal shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-teal-dark">
                Schedule 14 pre-filled and saved as draft in ITAS
              </div>
              <div className="text-xs text-slate-500 mt-0.5">{result.message}</div>
            </div>
          </div>

          {result.screenshotBase64 && (
            <div className="card overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100">
                <h2 className="text-sm font-semibold text-navy">
                  Preview of your pre-filled return
                </h2>
              </div>
              <div className="p-4">
                <img
                  src={`data:image/png;base64,${result.screenshotBase64}`}
                  alt="Pre-filled ITAS Company return"
                  className="w-full rounded-lg border border-slate-200"
                />
              </div>
            </div>
          )}

          <div className="card p-5 bg-amber-50 border-amber-200 border">
            <h2 className="section-title text-amber-800">
              Next steps to finish and submit your return
            </h2>
            <ol className="space-y-2">
              {[
                'Log into ITAS at itas.namra.org.na',
                'Click Return in the top menu, then Drafts',
                'Select Tax Type: Income Tax, Return Type: Income Tax Return for Company',
                'Your pre-filled return will appear — click it to open',
                'Complete Schedule 14\'s Business Activities description and Revenue Code',
                'Complete every other schedule ITAS requires (Turnover Size, interest/dividends, capital allowances, capital gains, etc.)',
                'Review all values carefully against your accounting records',
                'Click Submit to file your return',
              ].map((step, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-amber-800">
                  <span className="w-5 h-5 bg-amber-200 rounded-full flex items-center
                                   justify-center text-xs font-bold shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => { setResult(null); setTin(company?.tin ?? '') }}
              className="btn-outline flex-1"
            >
              Pre-fill Again
            </button>
            <a
              href="https://itas.namra.org.na/e-Portal"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary flex-1 flex items-center justify-center gap-2"
            >
              Open ITAS to Submit
              <ExternalLink size={14} />
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
