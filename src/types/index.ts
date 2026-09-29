// ─── API Response wrapper ─────────────────────────────────────────────────
export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
  errorCode?: string
}

// ─── Auth ─────────────────────────────────────────────────────────────────
export interface LoginRequest  { email: string; password: string }
export interface RegisterRequest {
  email: string; password: string; fullName: string; role: string; tin: string
}
export type TaxpayerCategory = 'PAYE_ONLY' | 'PAYE_ADDITIONAL' | 'PROVISIONAL'

export interface AuthResponse {
  token: string
  userId: number
  email: string
  fullName: string
  role: string
  tin: string
  country: string
  taxpayerCategory: TaxpayerCategory
}

// ─── Transactions ─────────────────────────────────────────────────────────
export interface Transaction {
  id: number
  userId: number
  taxYear: string
  transactionDate: string
  description: string
  amount: number
  transactionType: 'CREDIT' | 'DEBIT'
  bankReference?: string
  bankSource?: string
  category?: string
  status: 'RAW' | 'CLASSIFIED' | 'REVIEWED'
  deductiblePercentage?: number
  originalTaxYear?: string | null   // date-derived year, set when reassigned to another period
}

// ─── Tax Return ───────────────────────────────────────────────────────────
export interface TaxReturnModel {
  taxYear: string
  // Income breakdown (present when derived from transactions; null for PAYE5 override)
  salary?: number | null
  commission?: number | null
  freelanceIncome?: number | null
  rentalIncome?: number | null
  farmingIncome?: number | null
  interestIncome?: number | null
  businessIncome?: number | null
  allowanceIncome?: number | null
  otherIncome?: number | null
  grossIncome: number
  transactionCount: number
  pensionContributions: number
  medicalExpenses: number
  donationsToApprovedBodies: number
  studyLoanInterest: number
  otherDeductions: number
  totalDeductions: number
  taxableIncome: number
  grossTax: number
  rebates: number
  netTax: number
  payeAlreadyPaid: number
  provisionalTaxPaid?: number   // >0 when detected from TAX_PROVISIONAL transactions
  refundOrLiability: number
  status: 'REFUND' | 'LIABILITY' | 'BREAK_EVEN'
  statusLabel: string
  effectiveTaxRate: number
  // Provisional projection (present only for transaction-derived returns)
  projectedAnnualNetTax?: number | null
  monthsOfData?: number | null
  // Ring-fenced deductions — rental/trade expenses may only offset that basket's
  // own income. Two entries (RENTAL, TRADE), always present even when all-zero.
  ringFencedBaskets?: RingFencedBasket[]
}

export interface RingFencedBasket {
  basket: 'RENTAL' | 'TRADE' | 'FARMING'
  incomeLabel: string
  income: number
  expenses: number
  lossCarriedForwardIn: number
  allowedDeduction: number
  excessCarriedForwardOut: number
}

// ─── Income summary (from classified transactions) ────────────────────────
export interface IncomeSummary {
  category: string
  displayName: string
  totalAmount: number
  transactionCount: number
}

// ─── Deductions ───────────────────────────────────────────────────────────
export interface DeductionSuggestion {
  category: string
  displayName: string
  totalAmount: number
  transactionCount: number
  message: string
  itaReference: string
}

// ─── Subscription ─────────────────────────────────────────────────────────
export interface Subscription {
  id: number
  userId: number
  plan: 'BASIC' | 'PROFESSIONAL' | 'BUSINESS' | 'PRACTITIONER'
  status: 'ACTIVE' | 'EXPIRED' | 'CANCELLED' | 'PENDING'
  expiresAt: string
  createdAt: string
}

// ─── PAYE5 OCR ────────────────────────────────────────────────────────────
export interface Paye5Result {
  success: boolean
  found?: boolean
  message: string
  fieldsFound: number
  grossIncome?: number
  payeDeducted?: number
  pensionContributions?: number
  medicalContributions?: number
  employerTin?: string
  taxYear?: string
  uploadedAt?: string
  hasFile?: boolean
}

// ─── Trial Balance / bank-statement profit-loss import ─────────────────────
// TaxLine is the vocabulary both import sources map their lines to — the
// same one Trial Balance always used, now also used for bank statements
// (individual TransactionCategory has no business-expense vocabulary).
export type TaxLine =
  | 'TRADING_INCOME' | 'RENTAL_INCOME' | 'INTEREST_INCOME' | 'OTHER_INCOME'
  | 'COST_OF_SALES' | 'SALARIES_AND_WAGES' | 'RENT_EXPENSE'
  | 'REPAIRS_AND_MAINTENANCE' | 'VEHICLE_EXPENSES' | 'TRAVEL_EXPENSES'
  | 'PROFESSIONAL_FEES' | 'INSURANCE' | 'TELECOMMUNICATIONS' | 'BANK_CHARGES'
  | 'DEPRECIATION' | 'OTHER_DEDUCTIBLE_EXPENSE'
  | 'DRAWINGS' | 'CAPITAL_EXPENDITURE' | 'NON_DEDUCTIBLE_EXPENSE'
  | 'UNMAPPED'

export interface TrialBalanceAccountLine {
  accountCode: string
  accountName: string
  debit: number
  credit: number
  suggestedLine: TaxLine
  displayName: string
}

export interface TrialBalanceImportResponse {
  taxYear: string
  totalAccounts: number
  unmappedCount: number
  accounts: TrialBalanceAccountLine[]
  message: string
}

export interface TrialBalanceCalculateResponse {
  taxYear: string
  totalIncome: number
  totalExpenses: number
  accountingProfitLoss: number
  totalAccounts: number
  mappedAccounts: number
  unmappedAccounts: number
  message: string
}

// A bank-statement transaction persisted for a company's "Accounting" page —
// classified with TaxLine, not the individual TransactionCategory vocabulary.
export interface CompanyTransaction {
  id: number
  companyId: number
  transactionDate: string
  description: string
  amount: number
  transactionType: string
  bankSource?: string
  taxLine: TaxLine
}

export interface CompanyTransactionSummary {
  totalIncome: number
  totalExpenses: number
  accountingProfitLoss: number
  totalTransactions: number
  unmappedCount: number
}

// Which accounting method (Bank Statement or Trial Balance) a company uses
// for a given tax year's accounting profit/(loss) — see AccountingPage.tsx
// and CompanyPage.tsx, which both key off this per tax year.
export interface CompanyAccountingMethodSelection {
  method: 'BANK_STATEMENT' | 'TRIAL_BALANCE' | null
  accountingProfitLoss: number | null
}

// ─── Chat ─────────────────────────────────────────────────────────────────
export interface ChatMessage {
  role: 'USER' | 'ASSISTANT'
  content: string
  createdAt?: string
}

// ─── Dashboard ────────────────────────────────────────────────────────────
export interface DashboardSummary {
  grossIncome: number
  netTax: number
  refundOrLiability: number
  status: 'REFUND' | 'LIABILITY' | 'BREAK_EVEN'
  effectiveTaxRate: number
  transactionCount: number
  daysUntilDeadline: number
  deadlineDate: string
  taxYear: string
}

// ─── Tax Certificate (Retirement Fund / Study Policy) ─────────────────────
export interface TaxCertItem {
  id: number
  taxYear: string
  amount?: number
  name?: string
  originalFilename?: string
  uploadedAt?: string
  hasFile: boolean
}

export interface TaxCertListResult {
  items: TaxCertItem[]
  totalAmount: number
}

export interface TaxCertUploadResult {
  success: boolean
  id?: number
  taxYear?: string
  amount?: number
  message: string
}

// ─── Practitioner clients ─────────────────────────────────────────────────
export interface ClientSummary {
  id: number
  fullName: string
  email: string
  role: string
  plan: string
  subscriptionStatus: string
  expiresAt: string | null
}

// ─── ITAS Pre-fill ────────────────────────────────────────────────────────
export interface ItasPreFillResponse {
  success: boolean
  message: string
  screenshotBase64?: string
  taxYear: number
  warnings?: string
}

export interface LabelValuePair {
  label: string
  value: string
}

// ─── Company Documents ──────────────────────────────────────────────────────
export interface CompanyDocument {
  id: number
  label?: string
  originalFilename: string
  contentType?: string
  uploadedAt: string
}

export interface ItasTaxpayerStatement {
  found: boolean
  fields: LabelValuePair[]
  fetchedAt?: string
}

// ─── Companies (corporate tax) ─────────────────────────────────────────────
export interface Company {
  id: number
  name: string
  registrationNumber?: string
  tin?: string
  country: string
}

export type FixedAssetCategory =
  | 'FISHING_VESSEL' | 'OFFICE_EQUIPMENT' | 'MOTOR_VEHICLE'
  | 'PLANT_MACHINERY' | 'BUILDING' | 'OTHER'

export interface FixedAsset {
  id: number
  companyId: number
  category: FixedAssetCategory
  description?: string
  cost: number
  taxYearAcquired: number
  accountingUsefulLifeYears: number
  taxWriteOffPeriodYears: number
  disposedInTaxYear?: number | null
  disposalProceeds?: number | null

  // Computed for the requested tax year — undefined unless a year was requested.
  openingTaxValue?: number
  taxAllowanceThisYear?: number
  closingTaxValue?: number
  openingAccountingValue?: number
  accountingDepreciationThisYear?: number
  closingAccountingValue?: number
  recoupment?: number
  scrappingAllowance?: number
  accountingProfitOnDisposal?: number
}

// Request body for saving/calculating a company tax return — manual inputs only.
export interface CompanyTaxReturnRequest {
  taxYearLabel: string
  yearEndDate: string
  accountingProfitLoss: number

  donationsPaid: number
  donationsReceived: number
  fairValueAdjustmentOfInvestments: number
  unrealisedForexProfitLoss: number
  impairmentOfFixedAssets: number
  impairmentOfInvestments: number
  legalFees: number
  dividendsReceived: number
  penalties: number
  capitalGainOnDisposalOfPPE: number
  profitOnDisposalOfIntangibleAssets: number
  profitOnDisposalOfInvestment: number
  loansWrittenOffOrImpaired: number

  depreciation: number
  unrealisedForexGainLoss: number
  consumableStock: number
  lossOnSaleOfFaIncludedInDonationsAndScrapped: number
  prepaymentsMade: number
  incomeReceivedInAdvance: number
  provisionForLeaveBonusVesselMaintenance: number
  provisionForDoubtfulDebts: number

  provisionalTax1st: number
  provisionalTax2nd: number
}

// Full breakdown of a calculated/saved company tax return.
export interface CompanyTaxReturn extends CompanyTaxReturnRequest {
  id: number
  companyId: number

  unrealisedForexGainLossReversal: number
  consumableStockReversal: number
  prepaymentsMadeReversal: number
  incomeReceivedInAdvanceReversal: number
  provisionForLeaveBonusReversal: number
  provisionForDoubtfulDebtsReversal: number

  wearAndTearTotal: number
  recoupmentTotal: number
  scrappingAllowanceTotal: number
  accountingProfitOnDisposalTotal: number

  permanentDifferencesTotal: number
  timingDifferencesTotal: number
  taxableIncome: number
  assessedLossBroughtForward: number
  assessedLossUsed: number
  assessedLossCarriedForwardOut: number
  taxableProfit: number
  taxRate: number
  taxPayable: number
  refundOrTopUp: number
}