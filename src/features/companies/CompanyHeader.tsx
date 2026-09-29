import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { ApiResponse, Company } from '../../types'

// A BUSINESS account owns exactly one company, provisioned at registration —
// shared by every page in the company workspace (Returns/Tax Return, Fixed
// Assets) so each fetches/edits the same record consistently.
export function useMyCompany(enabled: boolean = true) {
  return useQuery({
    queryKey: ['my-company'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<Company>>('/companies/me')
      return res.data.data
    },
    enabled,
  })
}

// Display-only — company details are edited from the Profile page
// (see CompanyDetailsCard in ProfilePage.tsx), not from every page that
// happens to show this header.
export function CompanyHeader({ company, subtitle }: { company?: Company; subtitle: string }) {
  return (
    <div>
      <h1 className="page-title">{company?.name ?? 'Your Company'}</h1>
      <p className="page-subtitle">
        {company?.registrationNumber || company?.tin
          ? `${company?.registrationNumber ?? ''} ${company?.tin ? `· TIN ${company.tin}` : ''}`.trim()
          : subtitle}
      </p>
    </div>
  )
}
