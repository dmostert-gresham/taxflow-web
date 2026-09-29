import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './stores/authStore'
import { useInactivityTimeout } from './hooks/useInactivityTimeout'
import AppShell from './components/layout/AppShell'
import LoginPage from './features/auth/LoginPage'
import RegisterPage from './features/auth/RegisterPage'
import DashboardPage from './features/dashboard/DashboardPage'
import TransactionsPage from './features/transactions/TransactionsPage'
import ReturnsPage from './features/returns/ReturnsPage'
import DocumentsPage from './features/documents/DocumentsPage'
import AssistantPage from './features/assistant/AssistantPage'
import BillingPage from './features/billing/BillingPage'
import ItasPreFillPage from './features/returns/ItasPreFillPage'
import TaxpayerStatementPage from './features/returns/TaxpayerStatementPage'
import AdminUsersPage from './features/admin/AdminUsersPage'
import ProfilePage from './features/profile/ProfilePage'
import PractitionerClientsPage from './features/practitioner/PractitionerClientsPage'
import CompanyPage from './features/companies/CompanyPage'
import FixedAssetsPage from './features/companies/FixedAssetsPage'
import AccountingPage from './features/companies/AccountingPage'
import CompanyItasPreFillPage from './features/companies/CompanyItasPreFillPage'
import CompanyDocumentsPage from './features/companies/CompanyDocumentsPage'
import PrivacyPolicyPage from './features/legal/PrivacyPolicyPage'
import ForgotPasswordPage from './features/auth/ForgotPasswordPage'
import ResetPasswordPage from './features/auth/ResetPasswordPage'

function RequireAuth({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />
}

function RequireGuest({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return isAuthenticated ? <Navigate to="/dashboard" replace /> : <>{children}</>
}

// BUSINESS accounts get the company workspace (accounting profit/loss →
// permanent/timing differences → tax payable) at the same "Returns" nav
// entry everyone else uses for the individual tax calculator.
function DocumentsRoute() {
  const role = useAuthStore((s) => s.user?.role)
  return role === 'BUSINESS' ? <CompanyDocumentsPage /> : <DocumentsPage />
}

function ReturnsRoute() {
  const role = useAuthStore((s) => s.user?.role)
  return role === 'BUSINESS' ? <CompanyPage /> : <ReturnsPage />
}

export default function App() {
  useInactivityTimeout()

  return (
    <Routes>
      {/* Public routes */}
      <Route path="/privacy" element={<PrivacyPolicyPage />} />

      {/* Guest routes */}
      <Route path="/login" element={
        <RequireGuest><LoginPage /></RequireGuest>
      } />
      <Route path="/register" element={
        <RequireGuest><RegisterPage /></RequireGuest>
      } />
      <Route path="/forgot-password" element={
        <RequireGuest><ForgotPasswordPage /></RequireGuest>
      } />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Authenticated routes — inside AppShell (sidebar layout) */}
      <Route path="/" element={
        <RequireAuth><AppShell /></RequireAuth>
      }>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard"     element={<DashboardPage />} />
        <Route path="transactions"  element={<TransactionsPage />} />
        <Route path="returns"       element={<ReturnsRoute />} />
        <Route path="accounting"    element={<AccountingPage />} />
        <Route path="fixed-assets"  element={<FixedAssetsPage />} />
        <Route path="returns/itas"  element={<ItasPreFillPage />} />
        <Route path="companies/itas" element={<CompanyItasPreFillPage />} />
        <Route path="taxpayer-statement" element={<TaxpayerStatementPage />} />
        <Route path="documents"     element={<DocumentsRoute />} />
        <Route path="assistant"     element={<AssistantPage />} />
        <Route path="billing"       element={<BillingPage />} />
        <Route path="profile"       element={<ProfilePage />} />
          <Route path="/admin/users"           element={<AdminUsersPage />} />
          <Route path="practitioner/clients"  element={<PractitionerClientsPage />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
