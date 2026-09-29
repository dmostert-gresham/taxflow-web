import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Building2, Plus, Trash2, Loader2, Layers, PackageX } from 'lucide-react'
import { api, formatNAD, extractErrorMessage } from '../../api/client'
import type { ApiResponse, FixedAsset, FixedAssetCategory } from '../../types'
import { useMyCompany, CompanyHeader } from './CompanyHeader'
import toast from 'react-hot-toast'

const CATEGORY_LABELS: Record<FixedAssetCategory, string> = {
  FISHING_VESSEL: 'Fishing Vessel',
  OFFICE_EQUIPMENT: 'Office Equipment',
  MOTOR_VEHICLE: 'Motor Vehicle',
  PLANT_MACHINERY: 'Plant & Machinery',
  BUILDING: 'Building',
  OTHER: 'Other',
}

const emptyAssetForm = {
  category: 'OFFICE_EQUIPMENT' as FixedAssetCategory,
  description: '',
  cost: '',
  taxYearAcquired: String(new Date().getFullYear()),
  accountingUsefulLifeYears: '5',
  taxWriteOffPeriodYears: '3',
}

export default function FixedAssetsPage() {
  const [taxYear, setTaxYear] = useState(String(new Date().getFullYear()))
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
      <CompanyHeader company={company} subtitle="Fixed asset register" />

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
          <Building2 size={32} className="mx-auto text-slate-300" />
          <p className="font-medium">No company profile found</p>
          <p className="text-sm">Contact support if this persists on a BUSINESS account.</p>
        </div>
      ) : (
        <FixedAssetRegister companyId={company.id} taxYear={taxYear} />
      )}
    </div>
  )
}

function FixedAssetRegister({ companyId, taxYear }: { companyId: number; taxYear: string }) {
  const queryClient = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyAssetForm)
  const [formError, setFormError] = useState('')
  const [removingId, setRemovingId] = useState<number | null>(null)
  const [disposingId, setDisposingId] = useState<number | null>(null)
  const [disposalProceeds, setDisposalProceeds] = useState('')

  const yearNum = Number(taxYear) || new Date().getFullYear()

  const { data: assets = [], isLoading } = useQuery({
    queryKey: ['fixed-assets', companyId, taxYear],
    queryFn: async () => {
      const res = await api.get<ApiResponse<FixedAsset[]>>(
        `/companies/${companyId}/assets`, { params: { taxYear: yearNum } }
      )
      return res.data.data
    },
    enabled: !!companyId,
  })

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<ApiResponse<FixedAsset>>(`/companies/${companyId}/assets`, {
        category: form.category,
        description: form.description,
        cost: Number(form.cost),
        taxYearAcquired: Number(form.taxYearAcquired),
        accountingUsefulLifeYears: Number(form.accountingUsefulLifeYears),
        taxWriteOffPeriodYears: Number(form.taxWriteOffPeriodYears),
      })
      return res.data.data
    },
    onSuccess: () => {
      toast.success('Asset added')
      queryClient.invalidateQueries({ queryKey: ['fixed-assets', companyId] })
      setShowForm(false)
      setForm(emptyAssetForm)
      setFormError('')
    },
    onError: (err) => setFormError(extractErrorMessage(err)),
  })

  const disposeMutation = useMutation({
    mutationFn: async ({ asset, proceeds }: { asset: FixedAsset; proceeds: number }) => {
      const res = await api.put<ApiResponse<FixedAsset>>(`/companies/${companyId}/assets/${asset.id}`, {
        category: asset.category,
        description: asset.description,
        cost: asset.cost,
        taxYearAcquired: asset.taxYearAcquired,
        accountingUsefulLifeYears: asset.accountingUsefulLifeYears,
        taxWriteOffPeriodYears: asset.taxWriteOffPeriodYears,
        disposedInTaxYear: yearNum,
        disposalProceeds: proceeds,
      })
      return res.data.data
    },
    onSuccess: () => {
      toast.success('Asset disposal recorded')
      queryClient.invalidateQueries({ queryKey: ['fixed-assets', companyId] })
      setDisposingId(null)
      setDisposalProceeds('')
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  })

  const removeMutation = useMutation({
    mutationFn: async (assetId: number) => {
      await api.delete(`/companies/${companyId}/assets/${assetId}`)
    },
    onSuccess: () => {
      toast.success('Asset removed')
      queryClient.invalidateQueries({ queryKey: ['fixed-assets', companyId] })
      setRemovingId(null)
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  })

  const set = (field: keyof typeof emptyAssetForm) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }))

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={() => { setShowForm(true); setFormError('') }} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> Add Asset
        </button>
      </div>

      {showForm && (
        <div className="card p-6 border border-slate-200 space-y-4">
          <h2 className="font-display font-semibold text-navy">New Fixed Asset</h2>
          <form
            onSubmit={(e) => { e.preventDefault(); createMutation.mutate() }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-4"
          >
            <div>
              <label className="label">Category</label>
              <select className="input" value={form.category} onChange={set('category')}>
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="label">Description</label>
              <input className="input" type="text" placeholder="Delivery vehicle"
                value={form.description} onChange={set('description')} />
            </div>
            <div>
              <label className="label">Cost (N$)</label>
              <input className="input" type="number" min="0.01" step="0.01"
                value={form.cost} onChange={set('cost')} required />
            </div>
            <div>
              <label className="label">Tax year acquired</label>
              <input className="input" type="number"
                value={form.taxYearAcquired} onChange={set('taxYearAcquired')} required />
            </div>
            <div>
              <label className="label">Accounting useful life (years)</label>
              <input className="input" type="number" min="1"
                value={form.accountingUsefulLifeYears} onChange={set('accountingUsefulLifeYears')} required />
            </div>
            <div>
              <label className="label">Tax write-off period (years)</label>
              <input className="input" type="number" min="1"
                value={form.taxWriteOffPeriodYears} onChange={set('taxWriteOffPeriodYears')} required />
            </div>

            {formError && (
              <div className="sm:col-span-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-600">
                {formError}
              </div>
            )}

            <div className="sm:col-span-3 flex gap-3">
              <button type="submit" disabled={createMutation.isPending} className="btn-primary flex items-center gap-2">
                {createMutation.isPending ? <><Loader2 size={15} className="animate-spin" /> Adding…</> : 'Add Asset'}
              </button>
              <button type="button" onClick={() => { setShowForm(false); setFormError('') }} className="btn-outline">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center gap-2 text-slate-400 py-12 justify-center">
          <Loader2 size={18} className="animate-spin" /> <span>Loading assets…</span>
        </div>
      ) : assets.length === 0 ? (
        <div className="card p-12 text-center text-slate-400 space-y-2">
          <Layers size={32} className="mx-auto text-slate-300" />
          <p className="font-medium">No assets in the register yet</p>
          <p className="text-sm">Click "Add Asset" to start building the fixed-asset register.</p>
        </div>
      ) : (
        <div className="card overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left">
                <th className="table-header">Asset</th>
                <th className="table-header">Cost</th>
                <th className="table-header">Closing Tax Value ({taxYear})</th>
                <th className="table-header">Wear &amp; Tear ({taxYear})</th>
                <th className="table-header">Closing Accounting Value</th>
                <th className="table-header">Status</th>
                <th className="table-header"></th>
              </tr>
            </thead>
            <tbody>
              {assets.map((asset) => (
                <tr key={asset.id} className="hover:bg-slate-50 transition-colors">
                  <td className="table-cell font-medium text-navy">
                    {asset.description || CATEGORY_LABELS[asset.category]}
                    <div className="text-xs text-slate-400 font-normal">{CATEGORY_LABELS[asset.category]} · acquired {asset.taxYearAcquired}</div>
                  </td>
                  <td className="table-cell text-slate-500">{formatNAD(asset.cost)}</td>
                  <td className="table-cell text-slate-500">{formatNAD(asset.closingTaxValue ?? 0)}</td>
                  <td className="table-cell text-slate-500">{formatNAD(asset.taxAllowanceThisYear ?? 0)}</td>
                  <td className="table-cell text-slate-500">{formatNAD(asset.closingAccountingValue ?? 0)}</td>
                  <td className="table-cell">
                    {asset.disposedInTaxYear
                      ? <span className="badge-gray">Disposed {asset.disposedInTaxYear}</span>
                      : <span className="badge-green">Held</span>}
                  </td>
                  <td className="table-cell">
                    <div className="flex items-center gap-3 justify-end">
                      {removingId === asset.id ? (
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span>Remove?</span>
                          <button onClick={() => removeMutation.mutate(asset.id)} className="text-red-500 hover:text-red-600 font-medium">Yes</button>
                          <button onClick={() => setRemovingId(null)} className="text-slate-400 hover:text-slate-600">No</button>
                        </div>
                      ) : disposingId === asset.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            className="input w-28 py-1"
                            type="number" min="0" step="0.01" placeholder="Proceeds"
                            value={disposalProceeds}
                            onChange={(e) => setDisposalProceeds(e.target.value)}
                            autoFocus
                          />
                          <button
                            onClick={() => disposeMutation.mutate({ asset, proceeds: Number(disposalProceeds) || 0 })}
                            className="text-teal-600 hover:text-teal-700 text-xs font-medium"
                          >
                            Confirm
                          </button>
                          <button onClick={() => setDisposingId(null)} className="text-slate-400 hover:text-slate-600 text-xs">Cancel</button>
                        </div>
                      ) : (
                        <>
                          {!asset.disposedInTaxYear && (
                            <button
                              onClick={() => { setDisposingId(asset.id); setDisposalProceeds('') }}
                              className="flex items-center gap-1.5 text-xs font-medium text-navy hover:text-teal transition-colors"
                            >
                              <PackageX size={13} /> Dispose
                            </button>
                          )}
                          <button onClick={() => setRemovingId(asset.id)} className="text-slate-300 hover:text-red-400 transition-colors">
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
