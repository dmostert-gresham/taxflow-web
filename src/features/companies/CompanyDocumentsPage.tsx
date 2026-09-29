import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Upload, AlertCircle, RefreshCw, Eye, Trash2, Save, Pencil, FileText } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import type { ApiResponse, CompanyDocument } from '../../types'
import { useTaxYearStore } from '../../stores/taxYearStore'
import { useMyCompany } from './CompanyHeader'
import toast from 'react-hot-toast'
import clsx from 'clsx'

export default function CompanyDocumentsPage() {
  const taxYear = useTaxYearStore((s) => s.taxYear)
  const { data: company, isLoading: companyLoading } = useMyCompany()

  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)

  const [uploading, setUploading] = useState(false)
  const [label, setLabel] = useState('')
  const [error, setError] = useState('')

  const companyId = company?.id

  const { data: documents, isFetching } = useQuery({
    queryKey: ['company-documents', companyId, taxYear],
    queryFn: async () => {
      const res = await api.get<ApiResponse<CompanyDocument[]>>(
        `/companies/${companyId}/documents`, { params: { taxYear } }
      )
      return res.data.data
    },
    enabled: !!companyId,
  })

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0 || !companyId) return
    setUploading(true)
    setError('')

    const formData = new FormData()
    Array.from(files).forEach((file) => formData.append('files', file))
    formData.append('taxYear', taxYear)
    if (label.trim()) formData.append('label', label.trim())

    try {
      await api.post(`/companies/${companyId}/documents`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success(files.length === 1 ? 'Document uploaded' : `${files.length} documents uploaded`)
      setLabel('')
      queryClient.invalidateQueries({ queryKey: ['company-documents', companyId, taxYear] })
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  if (companyLoading) {
    return (
      <div className="flex items-center gap-2 text-slate-400 py-24 justify-center">
        <RefreshCw size={18} className="animate-spin" /> <span>Loading your company…</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Documents</h1>
          <p className="page-subtitle">
            Upload annual financial statements, vehicle documents, and anything else you want on record
          </p>
        </div>
        <span className="text-sm text-slate-500 self-center">
          Tax year: <span className="font-semibold text-navy">{taxYear}</span>
        </span>
      </div>

      {!company ? (
        <div className="card p-12 text-center text-slate-400 space-y-2">
          <p className="font-medium">No company profile found</p>
          <p className="text-sm">Contact support if this persists on a BUSINESS account.</p>
        </div>
      ) : (
        <div className="card p-5 space-y-4">
          <div>
            <label className="label">Label (optional, applied to this upload)</label>
            <input
              type="text"
              className="input"
              placeholder="e.g. 2025 Annual Financial Statements, Toyota Hilux — registration"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>

          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".png,.jpg,.jpeg,.pdf,.doc,.docx,.xls,.xlsx"
            className="hidden"
            onChange={handleUpload}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className={clsx(
              'w-full border-2 border-dashed rounded-xl p-4 text-center transition-colors',
              uploading
                ? 'border-navy/20 bg-navy/3 cursor-wait'
                : 'border-slate-200 hover:border-navy/30 hover:bg-slate-50 cursor-pointer'
            )}
          >
            {uploading ? (
              <div className="flex items-center justify-center gap-2">
                <RefreshCw size={16} className="text-navy animate-spin" />
                <span className="text-sm text-slate-500">Uploading…</span>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2">
                <Upload size={16} className="text-slate-400" />
                <span className="text-sm font-medium text-slate-600">Upload documents</span>
                <span className="text-xs text-slate-400">PDF, images, Word or Excel — multiple at once</span>
              </div>
            )}
          </button>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex gap-2">
              <AlertCircle size={14} className="text-red-500 shrink-0 mt-0.5" />
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          <div className="border-t border-slate-100 pt-4">
            {isFetching ? (
              <div className="flex items-center gap-2 text-slate-400 py-6 justify-center">
                <RefreshCw size={16} className="animate-spin" /> Loading…
              </div>
            ) : !documents || documents.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-4">
                No documents uploaded for {taxYear}.
              </p>
            ) : (
              <div className="space-y-2">
                {documents.map((doc) => (
                  <DocumentRow key={doc.id} doc={doc} companyId={companyId!} taxYear={taxYear} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function DocumentRow({ doc, companyId, taxYear }: { doc: CompanyDocument; companyId: number; taxYear: string }) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [label, setLabel] = useState(doc.label ?? '')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const handleSave = async () => {
    setSaving(true)
    try {
      await api.put(`/companies/${companyId}/documents/${doc.id}`, { label: label.trim() || undefined })
      queryClient.invalidateQueries({ queryKey: ['company-documents', companyId, taxYear] })
      setEditing(false)
      toast.success('Saved')
    } catch (err) {
      toast.error(extractErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await api.delete(`/companies/${companyId}/documents/${doc.id}`)
      queryClient.invalidateQueries({ queryKey: ['company-documents', companyId, taxYear] })
      toast.success('Deleted')
    } catch (err) {
      toast.error(extractErrorMessage(err))
      setDeleting(false)
    }
  }

  const handleView = async () => {
    try {
      const res = await api.get<Blob>(`/companies/${companyId}/documents/${doc.id}/file`, { responseType: 'blob' })
      window.open(URL.createObjectURL(res.data), '_blank', 'noopener')
    } catch {
      toast.error('Could not load document')
    }
  }

  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-3 flex items-center gap-3">
      <FileText size={16} className="text-slate-400 shrink-0" />

      <div className="flex-1 min-w-0">
        {editing ? (
          <input
            type="text"
            className="input text-sm py-1.5"
            value={label}
            autoFocus
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
          />
        ) : (
          <>
            <p className="text-sm font-medium text-navy truncate">{doc.label || doc.originalFilename}</p>
            <p className="text-xs text-slate-400 truncate">
              {doc.originalFilename} · {new Date(doc.uploadedAt).toLocaleDateString('en-NA')}
            </p>
          </>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {editing ? (
          <button onClick={handleSave} disabled={saving} className="btn-ghost p-1.5 text-teal" title="Save">
            {saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
          </button>
        ) : (
          <button onClick={() => setEditing(true)} className="btn-ghost p-1.5 text-navy" title="Rename">
            <Pencil size={14} />
          </button>
        )}
        <button onClick={handleView} className="btn-ghost p-1.5 text-navy" title="View document">
          <Eye size={14} />
        </button>
        <button
          onClick={handleDelete}
          disabled={deleting}
          className="btn-ghost p-1.5 text-red-400 hover:text-red-600"
          title="Delete"
        >
          {deleting ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
        </button>
      </div>
    </div>
  )
}
