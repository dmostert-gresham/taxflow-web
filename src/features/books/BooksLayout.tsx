import { NavLink, Outlet } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import clsx from 'clsx'
import { api, extractErrorMessage } from '../../api/client'
import { useBooksCompany, useBooksStore, useBooksSettings, canAdmin } from './useBooks'
import { Loading, Empty } from './ui'
import type { MyOrganisation } from './types'

const SECTIONS = [
  { to: 'sales', label: 'Sales' },
  { to: 'purchases', label: 'Purchases' },
  { to: 'contacts', label: 'Contacts' },
  { to: 'items', label: 'Items' },
  { to: 'projects', label: 'Projects' },
  { to: 'banking', label: 'Banking' },
  { to: 'journals', label: 'Journals' },
  { to: 'vat', label: 'VAT' },
  { to: 'reports', label: 'Reports' },
  { to: 'budgets', label: 'Budgets' },
  { to: 'payroll', label: 'Payroll' },
  { to: 'accounts', label: 'Chart of accounts' },
  { to: 'settings', label: 'Settings' },
]

/** Shell for TaxFuse Books: organisation switcher, invitations, first-run setup, section tabs. */
export default function BooksLayout() {
  const { org, orgs, active, isLoading } = useBooksCompany()
  const setCompanyId = useBooksStore((s) => s.setCompanyId)
  const invitations = orgs.filter((o) => o.status === 'INVITED')
  const { data: settings, isLoading: settingsLoading } = useBooksSettings(org?.companyId)

  if (isLoading) return <Loading label="Loading your books…" />

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">{org?.companyName ?? 'Books'}</h1>
          <p className="page-subtitle">
            TaxFuse Books{org && <> · your role: {org.role.toLowerCase().replace('_', ' ')}</>}
          </p>
        </div>
        {active.length > 1 && (
          <label className="flex items-center gap-2 text-sm text-slate-500">
            Organisation
            <select className="input w-64" value={org?.companyId}
                    onChange={(e) => setCompanyId(Number(e.target.value))}>
              {active.map((o) => <option key={o.companyId} value={o.companyId}>{o.companyName}</option>)}
            </select>
          </label>
        )}
      </div>

      {invitations.length > 0 && <Invitations invitations={invitations} />}

      {!org ? (
        <Empty title="You don't have access to any books yet">
          A business account gets its own books. Advisers see a client's books once the client invites them.
        </Empty>
      ) : settingsLoading ? <Loading /> : settings && !settings.chartSeeded ? (
        <SetUpChart companyId={org.companyId} isAdmin={canAdmin(org.role)} />
      ) : (
        <>
          <nav className="flex gap-1 overflow-x-auto border-b border-slate-200">
            {SECTIONS.map((s) => (
              <NavLink key={s.to} to={s.to} className={({ isActive }) => clsx(
                'px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors',
                isActive ? 'border-blue text-blue' : 'border-transparent text-slate-500 hover:text-navy')}>
                {s.label}
              </NavLink>
            ))}
          </nav>
          <Outlet context={{ companyId: org.companyId, role: org.role }} />
        </>
      )}
    </div>
  )
}

function Invitations({ invitations }: { invitations: MyOrganisation[] }) {
  const qc = useQueryClient()
  const respond = useMutation({
    mutationFn: ({ id, accept }: { id: number; accept: boolean }) =>
      api.post(`/organisations/invitations/${id}/${accept ? 'accept' : 'decline'}`),
    onSuccess: (_, v) => {
      toast.success(v.accept ? 'Invitation accepted' : 'Invitation declined')
      qc.invalidateQueries({ queryKey: ['organisations-mine'] })
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <div className="card p-4 space-y-2 border-blue/30">
      {invitations.map((i) => (
        <div key={i.membershipId} className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm">
            <strong>{i.companyName}</strong> invited you{i.invitedByEmail && <> ({i.invitedByEmail})</>} as{' '}
            {i.role.toLowerCase().replace('_', ' ')}.
          </span>
          <span className="flex gap-2">
            <button className="btn-outline py-1.5" disabled={respond.isPending}
                    onClick={() => respond.mutate({ id: i.membershipId, accept: false })}>Decline</button>
            <button className="btn-primary py-1.5" disabled={respond.isPending}
                    onClick={() => respond.mutate({ id: i.membershipId, accept: true })}>Accept</button>
          </span>
        </div>
      ))}
    </div>
  )
}

function SetUpChart({ companyId, isAdmin }: { companyId: number; isAdmin: boolean }) {
  const qc = useQueryClient()
  const seed = useMutation({
    mutationFn: () => api.post(`/companies/${companyId}/ledger/accounts/seed`),
    onSuccess: () => {
      toast.success('Chart of accounts created')
      qc.invalidateQueries({ queryKey: ['books-settings', companyId] })
      qc.invalidateQueries({ queryKey: ['ledger-accounts', companyId] })
    },
    onError: (e) => toast.error(extractErrorMessage(e)),
  })
  return (
    <div className="card p-10 text-center space-y-3">
      <p className="font-medium text-navy">Set up your books</p>
      <p className="text-sm text-slate-500 max-w-xl mx-auto">
        Start with the Namibian small-business chart of accounts. Every account is already mapped to a
        company tax line, so your tax return can use these figures. You can rename, add or archive accounts later.
      </p>
      {isAdmin ? (
        <button className="btn-primary" onClick={() => seed.mutate()} disabled={seed.isPending}>
          {seed.isPending ? 'Creating…' : 'Create chart of accounts'}
        </button>
      ) : <p className="text-sm text-slate-400">Ask the owner or an admin to set up the books.</p>}
    </div>
  )
}
