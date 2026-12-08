import { useQuery } from '@tanstack/react-query'
import { create } from 'zustand'
import { api } from '../../api/client'
import type { ApiResponse } from '../../types'
import type { MyOrganisation, LedgerAccount, BooksSettings, TrackingCategory, Item, Project } from './types'

// Which organisation's books are open. People can be members of several
// (their own company plus clients who invited them), so it's a choice that
// persists for the session.
interface BooksStore { companyId: number | null; setCompanyId: (id: number) => void }
const STORAGE_KEY = 'books_company_id'
export const useBooksStore = create<BooksStore>((set) => ({
  companyId: (() => {
    try { const v = sessionStorage.getItem(STORAGE_KEY); return v ? Number(v) : null } catch { return null }
  })(),
  setCompanyId: (id) => {
    try { sessionStorage.setItem(STORAGE_KEY, String(id)) } catch { /* ignore */ }
    set({ companyId: id })
  },
}))

export function useMyOrganisations() {
  return useQuery({
    queryKey: ['organisations-mine'],
    queryFn: async () => (await api.get<ApiResponse<MyOrganisation[]>>('/organisations/mine')).data.data,
  })
}

/** The open organisation: the chosen one if still an active membership, else the first active one. */
export function useBooksCompany() {
  const { data: orgs, isLoading } = useMyOrganisations()
  const chosen = useBooksStore((s) => s.companyId)
  const active = (orgs ?? []).filter((o) => o.status === 'ACTIVE')
  const org = active.find((o) => o.companyId === chosen) ?? active[0]
  return { org, orgs: orgs ?? [], active, isLoading }
}

const POSTING_ROLES = ['OWNER', 'ADMIN', 'STANDARD', 'ADVISER']
const ADMIN_ROLES = ['OWNER', 'ADMIN']
export const canPost = (role?: string) => !!role && POSTING_ROLES.includes(role)
export const canAdmin = (role?: string) => !!role && ADMIN_ROLES.includes(role)

export function useAccounts(companyId?: number) {
  return useQuery({
    queryKey: ['ledger-accounts', companyId],
    queryFn: async () =>
      (await api.get<ApiResponse<LedgerAccount[]>>(`/companies/${companyId}/ledger/accounts`)).data.data,
    enabled: !!companyId,
  })
}

export function useItems(companyId?: number) {
  return useQuery({
    queryKey: ['items', companyId],
    queryFn: async () => (await api.get<ApiResponse<Item[]>>(`/companies/${companyId}/items`)).data.data,
    enabled: !!companyId,
  })
}

export function useProjects(companyId?: number) {
  return useQuery({
    queryKey: ['projects', companyId],
    queryFn: async () => (await api.get<ApiResponse<Project[]>>(`/companies/${companyId}/projects`)).data.data,
    enabled: !!companyId,
  })
}

export function useTracking(companyId?: number) {
  return useQuery({
    queryKey: ['tracking', companyId],
    queryFn: async () => (await api.get<ApiResponse<TrackingCategory[]>>(`/companies/${companyId}/tracking`)).data.data,
    enabled: !!companyId,
  })
}

export function useBooksSettings(companyId?: number) {
  return useQuery({
    queryKey: ['books-settings', companyId],
    queryFn: async () =>
      (await api.get<ApiResponse<BooksSettings>>(`/companies/${companyId}/ledger/settings`)).data.data,
    enabled: !!companyId,
  })
}

/** Download a binary endpoint (PDF/XLSX) with the auth header and save or open it. */
export async function downloadFile(path: string, filename: string, open = false) {
  const res = await api.get(path, { responseType: 'blob' })
  const url = URL.createObjectURL(res.data as Blob)
  if (open) {
    window.open(url, '_blank', 'noopener')
  } else {
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const today = () => new Date().toISOString().slice(0, 10)

export function financialYear(endMonth: number, ref = new Date()): { from: string; to: string } {
  const startMonth = endMonth % 12 // 0-based month index of the first month
  let year = ref.getFullYear()
  if (ref.getMonth() < startMonth) year -= 1
  const from = new Date(Date.UTC(year, startMonth, 1))
  const to = new Date(Date.UTC(year + 1, startMonth, 0))
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) }
}
