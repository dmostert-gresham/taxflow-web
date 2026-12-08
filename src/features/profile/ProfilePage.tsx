import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, Link } from 'react-router-dom'
import { User, Mail, Hash, Calendar, Trash2, AlertTriangle, ShieldCheck, FileText, Globe, Briefcase, KeyRound, Eye, EyeOff, Lock, Building2, Loader2, Phone, MessageCircle } from 'lucide-react'
import { api, extractErrorMessage } from '../../api/client'
import { useAuthStore } from '../../stores/authStore'
import { useMyCompany } from '../companies/CompanyHeader'
import type { ApiResponse, TaxpayerCategory } from '../../types'
import toast from 'react-hot-toast'
import clsx from 'clsx'

interface UserProfile {
  id: number
  email: string
  fullName: string
  tin: string
  role: string
  country: string
  taxpayerCategory: TaxpayerCategory
  phoneNumber?: string
  whatsappOptIn?: boolean
  createdAt: string
}

const CATEGORY_OPTIONS: { value: TaxpayerCategory; label: string; description: string }[] = [
  {
    value: 'PAYE_ONLY',
    label: 'PAYE Only',
    description: 'Employment income only — upload PAYE5, no bank statement import',
  },
  {
    value: 'PAYE_ADDITIONAL',
    label: 'PAYE + Additional income',
    description: 'Employment income plus freelance, rental, or other income',
  },
  {
    value: 'PROVISIONAL',
    label: 'Provisional taxpayer',
    description: 'Self-employed or no PAYE — income derived from transactions',
  },
]

export default function ProfilePage() {
  const { logout } = useAuthStore()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [confirmText, setConfirmText]           = useState('')
  const [deleting, setDeleting]                 = useState(false)

  // ITAS credentials state
  const [itasTin, setItasTin]           = useState('')
  const [itasPassword, setItasPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<UserProfile>>('/users/me')
      return res.data.data
    },
  })

  const categoryMutation = useMutation({
    mutationFn: (taxpayerCategory: TaxpayerCategory) =>
      api.put('/users/me/taxpayer-category', { taxpayerCategory }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profile'] })
      queryClient.invalidateQueries({ queryKey: ['me'] })
      toast.success('Taxpayer type updated')
    },
    onError: () => toast.error('Could not update taxpayer type'),
  })

  const { data: itasStatus } = useQuery({
    queryKey: ['itas-credentials-status'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<{ stored: boolean; tin?: string; storedAt?: string }>>(
        '/itas/credentials/status'
      )
      return res.data.data
    },
  })

  const saveItasMutation = useMutation({
    mutationFn: () => api.post('/itas/credentials', { tin: itasTin, password: itasPassword }),
    onSuccess: () => {
      toast.success('ITAS credentials saved securely')
      setItasTin('')
      setItasPassword('')
      queryClient.invalidateQueries({ queryKey: ['itas-credentials-status'] })
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  })

  const deleteItasMutation = useMutation({
    mutationFn: () => api.delete('/itas/credentials'),
    onSuccess: () => {
      toast.success('ITAS credentials cleared')
      queryClient.invalidateQueries({ queryKey: ['itas-credentials-status'] })
    },
    onError: (err) => toast.error(extractErrorMessage(err)),
  })

  const handleDeleteAccount = async () => {
    setDeleting(true)
    try {
      await api.delete('/users/me')
      logout()
      navigate('/login', { replace: true })
      toast.success('Your account has been deleted.')
    } catch {
      toast.error('Could not delete account. Please try again.')
      setDeleting(false)
    }
  }

  const memberSince = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('en-NA', {
        day: 'numeric', month: 'long', year: 'numeric',
      })
    : '—'

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="page-title">Profile</h1>
        <p className="page-subtitle">Your account details</p>
      </div>

      {isLoading ? (
        <div className="card p-10 flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-navy/20 border-t-navy rounded-full animate-spin" />
        </div>
      ) : profile ? (
        <>
          {/* Avatar + name */}
          <div className="card p-6 flex items-center gap-5">
            <div className="w-16 h-16 rounded-full bg-navy flex items-center justify-center
                            text-white text-2xl font-bold shrink-0 select-none">
              {profile.fullName
                ?.split(' ')
                .map((n) => n[0])
                .join('')
                .toUpperCase()
                .slice(0, 2) ?? '?'}
            </div>
            <div>
              <div className="font-display font-bold text-navy text-xl">{profile.fullName}</div>
              <div className="text-slate-400 text-sm mt-0.5">{profile.email}</div>
              {profile.role === 'ADMIN' && (
                <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium
                                text-teal-dark bg-teal/10 px-2 py-0.5 rounded-full">
                  <ShieldCheck size={11} /> Administrator
                </div>
              )}
            </div>
          </div>

          {/* Details — editable, merged with Company Details for BUSINESS accounts
              so the same facts (name/TIN/country) aren't shown or edited twice */}
          <ProfileDetailsForm profile={profile} memberSince={memberSince} />

          {/* Taxpayer Type */}
          <div className="card p-6">
            <div className="flex items-center gap-2 mb-4">
              <Briefcase size={15} className="text-slate-400" />
              <span className="text-sm font-semibold text-slate-700">Taxpayer type</span>
            </div>
            <div className="space-y-2">
              {CATEGORY_OPTIONS
                .filter(opt => profile.role !== 'BUSINESS' || opt.value === 'PROVISIONAL')
                .map(opt => (
                <button
                  key={opt.value}
                  onClick={() => {
                    if (opt.value !== profile.taxpayerCategory) {
                      categoryMutation.mutate(opt.value)
                    }
                  }}
                  disabled={categoryMutation.isPending}
                  className={clsx(
                    'w-full text-left rounded-xl border px-4 py-3 transition-colors',
                    profile.taxpayerCategory === opt.value
                      ? 'border-navy bg-navy/5'
                      : 'border-slate-200 hover:border-slate-300',
                  )}
                >
                  <div className={clsx(
                    'text-sm font-medium',
                    profile.taxpayerCategory === opt.value ? 'text-navy' : 'text-slate-700',
                  )}>
                    {opt.label}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">{opt.description}</div>
                </button>
              ))}
            </div>
          </div>

          {/* ITAS Credentials */}
          <div className="card p-6">
            <div className="flex items-center gap-2 mb-4">
              <KeyRound size={15} className="text-slate-400" />
              <span className="text-sm font-semibold text-slate-700">ITAS e-Portal credentials</span>
            </div>

            {itasStatus?.stored ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3 bg-teal/5 border border-teal/20 rounded-xl px-4 py-3">
                  <Lock size={14} className="text-teal-dark shrink-0" />
                  <div className="flex-1">
                    <div className="text-sm font-medium text-navy">
                      TIN: {itasStatus.tin}
                    </div>
                    {itasStatus.storedAt && (
                      <div className="text-xs text-slate-400 mt-0.5">
                        Saved {new Date(itasStatus.storedAt).toLocaleDateString('en-NA', {
                          day: 'numeric', month: 'long', year: 'numeric',
                        })}
                      </div>
                    )}
                  </div>
                  <div className="text-xs font-medium text-teal-dark bg-teal/10 px-2 py-0.5 rounded-full">
                    Encrypted
                  </div>
                </div>
                <button
                  onClick={() => deleteItasMutation.mutate()}
                  disabled={deleteItasMutation.isPending}
                  className="btn-outline text-sm text-red-500 border-red-200 hover:bg-red-50
                             hover:text-red-600 hover:border-red-300 flex items-center gap-2"
                >
                  <Trash2 size={14} />
                  {deleteItasMutation.isPending ? 'Clearing…' : 'Clear credentials'}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  type="text"
                  value={itasTin}
                  onChange={(e) => setItasTin(e.target.value)}
                  placeholder="Tax Identification Number (TIN)"
                  className="input w-full"
                  inputMode="numeric"
                />
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={itasPassword}
                    onChange={(e) => setItasPassword(e.target.value)}
                    placeholder="ITAS e-Portal password"
                    className="input w-full pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <button
                  onClick={() => saveItasMutation.mutate()}
                  disabled={saveItasMutation.isPending || !itasTin.trim() || !itasPassword.trim()}
                  className={clsx(
                    'btn-primary text-sm w-full',
                    (saveItasMutation.isPending || !itasTin.trim() || !itasPassword.trim()) &&
                      'opacity-50 cursor-not-allowed',
                  )}
                >
                  {saveItasMutation.isPending ? 'Saving…' : 'Save credentials'}
                </button>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Your password is encrypted with AES-256-GCM before being stored. It is only
                  decrypted in memory during ITAS portal sessions and is never logged or transmitted
                  to third parties. You can remove it at any time.
                </p>
              </div>
            )}
          </div>

          {/* Privacy & Legal */}
          <div className="card p-6">
            <div className="flex items-center gap-2 mb-3">
              <FileText size={15} className="text-slate-400" />
              <span className="text-sm font-semibold text-slate-700">Privacy &amp; Legal</span>
            </div>
            <Link
              to="/privacy"
              target="_blank"
              className="text-sm text-navy hover:underline"
            >
              View Privacy Policy
            </Link>
            <p className="text-xs text-slate-400 mt-1">
              Learn what data we collect, how it is used, and how to exercise your rights under PIPA.
            </p>
          </div>

          {/* Danger zone */}
          <div className="card border border-red-100 p-6">
            <div className="flex items-start gap-3 mb-4">
              <AlertTriangle size={18} className="text-red-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-slate-800 text-sm">Delete account</div>
                <p className="text-slate-500 text-xs mt-1 leading-relaxed">
                  Permanently removes your account and all associated data — transactions,
                  returns, documents, and AI chat history. This cannot be undone.
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowDeleteDialog(true)}
              className="btn-outline text-sm text-red-500 border-red-200 hover:bg-red-50
                         hover:text-red-600 hover:border-red-300 flex items-center gap-2"
            >
              <Trash2 size={14} />
              Delete my account
            </button>
          </div>
        </>
      ) : null}

      {/* Delete confirmation dialog */}
      {showDeleteDialog && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center
                        justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-panel w-full max-w-md p-6 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <Trash2 size={18} className="text-red-500" />
              </div>
              <div>
                <div className="font-semibold text-slate-800">Delete account</div>
                <div className="text-slate-500 text-xs mt-0.5">This action is irreversible</div>
              </div>
            </div>

            <p className="text-slate-600 text-sm leading-relaxed">
              All your data will be permanently erased: transactions, tax returns, uploaded
              documents, PAYE5 certificates, and AI chat history.
            </p>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Type <span className="font-mono font-bold text-slate-800">DELETE</span> to confirm
              </label>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                className="input w-full"
                autoFocus
              />
            </div>

            <div className="flex gap-3 pt-1">
              <button
                onClick={() => { setShowDeleteDialog(false); setConfirmText('') }}
                disabled={deleting}
                className="btn-outline flex-1 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteAccount}
                disabled={confirmText !== 'DELETE' || deleting}
                className={clsx(
                  'flex-1 text-sm font-medium py-2 px-4 rounded-lg transition-colors',
                  confirmText === 'DELETE' && !deleting
                    ? 'bg-red-500 text-white hover:bg-red-600'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                )}
              >
                {deleting ? 'Deleting…' : 'Delete my account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Merged, always-editable Details card. For a BUSINESS account, fullName/tin/
 * country are the same facts shown on the Company entity (registered at
 * signup from the same values) — editing them here saves both together via
 * PUT /users/me (see UserController.updateProfile / CompanyService.syncFromProfile)
 * instead of showing two cards with the same data that can drift apart.
 * "Member since" is display-only, never part of the form payload.
 */
function ProfileDetailsForm({ profile, memberSince }: { profile: UserProfile; memberSince: string }) {
  const queryClient = useQueryClient()
  const authUser = useAuthStore((s) => s.user)
  const updateAuthUser = useAuthStore((s) => s.updateUser)
  const isBusiness = profile.role === 'BUSINESS'
  const { data: company } = useMyCompany(isBusiness)

  const [form, setForm] = useState({
    fullName: profile.fullName,
    email: profile.email,
    tin: profile.tin,
    country: profile.country,
    registrationNumber: '',
    phoneNumber: profile.phoneNumber ?? '',
    whatsappOptIn: profile.whatsappOptIn ?? false,
  })
  const [regNumberLoaded, setRegNumberLoaded] = useState(false)
  const [formError, setFormError] = useState('')

  // registrationNumber has no User-side copy, so it can only be prefilled
  // once the company query resolves (async) — everything else comes
  // synchronously from `profile` above.
  useEffect(() => {
    if (isBusiness && company && !regNumberLoaded) {
      setForm((f) => ({ ...f, registrationNumber: company.registrationNumber ?? '' }))
      setRegNumberLoaded(true)
    }
  }, [isBusiness, company, regNumberLoaded])

  const updateMutation = useMutation({
    mutationFn: async () => {
      const res = await api.put<ApiResponse<Record<string, unknown>>>('/users/me', {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        tin: form.tin.trim(),
        country: form.country,
        phoneNumber: form.phoneNumber.trim(),
        whatsappOptIn: form.whatsappOptIn,
        ...(isBusiness ? { registrationNumber: form.registrationNumber.trim() || undefined } : {}),
      })
      return res.data.data
    },
    onSuccess: () => {
      toast.success('Profile updated')
      queryClient.invalidateQueries({ queryKey: ['profile'] })
      if (isBusiness) queryClient.invalidateQueries({ queryKey: ['my-company'] })
      if (authUser) {
        updateAuthUser({
          ...authUser,
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          tin: form.tin.trim(),
          country: form.country,
        })
      }
    },
    onError: (err) => setFormError(extractErrorMessage(err)),
  })

  const set = (field: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [field]: e.target.value }))

  return (
    <div className="card p-6 space-y-4">
      <form
        onSubmit={(e) => { e.preventDefault(); setFormError(''); updateMutation.mutate() }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label flex items-center gap-1.5">
              <User size={13} className="text-slate-400" /> {isBusiness ? 'Company name' : 'Full name'}
            </label>
            <input className="input" type="text" value={form.fullName} onChange={set('fullName')} required />
          </div>
          <div>
            <label className="label flex items-center gap-1.5">
              <Mail size={13} className="text-slate-400" /> Email address
            </label>
            <input className="input" type="email" value={form.email} onChange={set('email')} required />
          </div>
          <div>
            <label className="label flex items-center gap-1.5">
              <Hash size={13} className="text-slate-400" /> Tax Identification Number (TIN)
            </label>
            <input
              className="input" type="text" value={form.tin}
              onChange={(e) => setForm((f) => ({ ...f, tin: e.target.value.replace(/\D/g, '') }))}
              maxLength={8} required
            />
          </div>
          <div>
            <label className="label flex items-center gap-1.5">
              <Globe size={13} className="text-slate-400" /> Tax jurisdiction
            </label>
            <select className="input" value={form.country} onChange={set('country')}>
              <option value="NAMIBIA">Namibia</option>
              <option value="SOUTH_AFRICA">South Africa</option>
            </select>
          </div>
          <div>
            <label className="label flex items-center gap-1.5">
              <Phone size={13} className="text-slate-400" /> Mobile number (optional)
            </label>
            <input
              className="input" type="tel" inputMode="tel" placeholder="+264811234567"
              value={form.phoneNumber}
              onChange={(e) => {
                const phoneNumber = e.target.value.replace(/[^\d+]/g, '')
                setForm((f) => ({ ...f, phoneNumber, whatsappOptIn: phoneNumber ? f.whatsappOptIn : false }))
              }}
              maxLength={16}
            />
          </div>
          {isBusiness && (
            <div>
              <label className="label flex items-center gap-1.5">
                <Building2 size={13} className="text-slate-400" /> Registration number
              </label>
              <input className="input" type="text" value={form.registrationNumber} onChange={set('registrationNumber')} />
            </div>
          )}
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-slate-200 px-4 py-3 cursor-pointer">
          <input
            type="checkbox" className="mt-0.5"
            checked={form.whatsappOptIn}
            disabled={!form.phoneNumber}
            onChange={(e) => setForm((f) => ({ ...f, whatsappOptIn: e.target.checked }))}
          />
          <span>
            <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
              <MessageCircle size={13} className="text-slate-400" /> Send me filing reminders on WhatsApp
            </span>
            <span className="block text-xs text-slate-400 mt-0.5">
              Get the 3, 2 and 1 month deadline reminders on WhatsApp as well as email. Requires a mobile
              number in international format (e.g. +264…). You can turn this off at any time.
            </span>
          </span>
        </label>

        {formError && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-600">
            {formError}
          </div>
        )}

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Calendar size={13} /> Member since {memberSince}
          </div>
          <button type="submit" disabled={updateMutation.isPending} className="btn-primary flex items-center gap-2 shrink-0">
            {updateMutation.isPending ? <><Loader2 size={15} className="animate-spin" /> Saving…</> : 'Save'}
          </button>
        </div>
      </form>
    </div>
  )
}
