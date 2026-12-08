// Shapes returned by the TaxFuse Books API (/api/companies/{id}/…).
export interface LedgerAccount {
  id: number; code: string; name: string; type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE'
  systemRole?: string; taxLine?: string; defaultVat: string; status: 'ACTIVE' | 'ARCHIVED'; inUse: boolean
}
export interface JournalLine {
  id?: number; accountId: number; accountCode?: string; accountName?: string; description?: string
  debit: number; credit: number; vatCode?: string; trackingOptionIds?: number[]
}
export interface Journal {
  id: number; date: string; narration: string; source: string; sourceRef?: string; status: string
  postedAt?: string; totalDebits: number; totalCredits: number; balanced: boolean; lines: JournalLine[]
}
export interface BooksSettings {
  financialYearEndMonth: number; lockDate?: string; vatRegistered: boolean; vatNumber?: string
  invoiceRemindersEnabled: boolean; invoicePaymentAccountId?: number; taxProfitSource: string; autoDepreciation: boolean; vetLevyLiable: boolean; chartSeeded: boolean
}
export interface BankAccount {
  id: number; ledgerAccountId: number; ledgerAccountCode?: string; ledgerAccountName?: string; bankName: string
  accountNumberMasked: string; accountHolder?: string; branchCode?: string
  unreconciledTotal: number; unreconciledCount: number; ledgerBalance: number
}
export interface StatementLine {
  id: number; bankAccountId: number; date: string; description: string; reference?: string; amount: number
  status: 'UNRECONCILED' | 'RECONCILED'; suggestedAccountId?: number; suggestedAccountCode?: string
  suggestedAccountName?: string; suggestedVatCode?: string; suggestionSource?: 'RULE' | 'AI'; journalId?: number
}
export interface MatchCandidate { journalId: number; date: string; narration: string; source: string; amount: number }
export interface Contact {
  id: number; name: string; customer: boolean; supplier: boolean; email?: string; phoneNumber?: string
  tin?: string; vatNumber?: string; paymentTermsDays?: number; status: string; outstanding: number; weOwe?: number
}
export interface SalesLine {
  id?: number; description: string; quantity: number; unitPrice: number; accountId: number
  accountCode?: string; accountName?: string; vatCode?: string; net?: number; vat?: number; trackingOptionIds?: number[]; itemId?: number; projectId?: number
}
export interface Payment {
  id: number; date: string; amount: number; type: 'BANK' | 'CREDIT_NOTE'; bankAccountId?: number
  creditNoteNumber?: string; reconciled: boolean
}
export interface Invoice {
  id: number; contactId: number; contactName: string; kind: 'INVOICE' | 'CREDIT_NOTE'; number: string
  reference?: string; issueDate: string; dueDate: string; status: 'DRAFT' | 'AWAITING_PAYMENT' | 'PAID' | 'VOIDED'
  subtotal: number; vatTotal: number; total: number; amountPaid: number; amountDue: number; overdue: boolean
  sentAt?: string; quoteId?: number; repeatingInvoiceId?: number; attachmentId?: number; lines?: SalesLine[]; payments?: Payment[]
  currency?: string; exchangeRate?: number; baseTotal?: number
}
export interface CaptureResponse {
  attachmentId: number; read: boolean; supplierName?: string; receiptTotal?: number; warnings: string[]
  suggestion: { contactId?: number; number?: string; issueDate: string; dueDate?: string
    lines: { description: string; quantity: number; unitPrice: number; accountId?: number; vatCode?: string }[] }
}
export interface Quote {
  id: number; contactId: number; contactName: string; number: string; reference?: string; issueDate: string
  expiryDate: string; expired: boolean; status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'DECLINED' | 'INVOICED'
  subtotal: number; vatTotal: number; total: number; invoiceId?: number; sentAt?: string; lines?: SalesLine[]
}
export interface Repeating {
  id: number; contactId: number; contactName: string; reference?: string; frequencyMonths: number
  nextRunDate: string; autoApprove: boolean; autoSend: boolean; status: 'ACTIVE' | 'PAUSED'; total: number
}
export interface VatFigures {
  standardSupplies: number; zeroRatedSupplies: number; exemptSupplies: number; outputVat: number
  standardPurchases: number; capitalPurchases: number; inputVat: number; netVat: number
}
export interface VatReturn {
  id: number; periodStart: string; periodEnd: string; dueDate: string; status: 'DRAFT' | 'FINALISED' | 'FILED'
  figures: VatFigures; changedSinceFinalised: boolean; otherVatAccountMovements: number
  lines?: { journalId: number; date: string; narration?: string; source: string; section: string; net: number; vat: number }[]
}
export interface ReportRow { accountId?: number; code?: string; name: string; amounts: number[] }
export interface ReportSection { title: string; rows: ReportRow[]; totals: number[] }
export interface ProfitAndLoss {
  periods: { from: string; to: string }[]; income: ReportSection; costOfSales: ReportSection
  grossProfit: number[]; operatingExpenses: ReportSection; netProfit: number[]
}
export interface BalanceSheet {
  asAt: string; financialYearStart: string; assets: ReportSection; liabilities: ReportSection; equity: ReportSection
  currentYearEarnings: number; netAssets: number; totalEquity: number; balanced: boolean
}
export interface AgedRow {
  contactId?: number; contactName: string; current: number; days1to30: number; days31to60: number
  days61to90: number; over90: number; total: number
}
export interface AgedReceivables { asAt: string; rows: AgedRow[]; totals: AgedRow; ledgerBalance: number }
export interface TaxProfit {
  from: string; to: string; source: string; accountingProfit: number
  income: { taxLine: string; amount: number }[]; expenses: { taxLine: string; amount: number }[]
  unmappedAccounts: string[]; hasPostings: boolean; suggestedDepreciationAddBack: number
  nonDeductibleExpenses: number; ready: boolean
}
export interface Member {
  id: number; userId: number; email: string; fullName?: string; role: string; status: string; joinedAt?: string
}
export interface MyOrganisation {
  membershipId: number; companyId: number; companyName: string; role: string; status: string; invitedByEmail?: string
}
export const VAT_CODES = ['STANDARD', 'ZERO_RATED', 'EXEMPT', 'NO_VAT', 'CAPITAL_GOODS', 'IMPORTED_SERVICES'] as const

export interface Depreciation {
  monthEnd: string; financialYearStart: string; taxYear: number; annualDepreciation: number; dueToDate: number
  alreadyPosted: number; amount: number; journalId?: number; note?: string
}

export interface MigrationAccountRow {
  xeroCode?: string; xeroName: string; code: string; name: string; type: string
  action: 'NEW' | 'EXISTING' | 'SYSTEM'; bank: boolean; balance: number; taxLine?: string
}
export interface MigrationPreview {
  xeroOrganisation?: string; conversionDate: string; accounts: MigrationAccountRow[]
  newAccounts: number; bankAccounts: number; newContacts: number; matchedContacts: number
  salesInvoices: number; salesCreditNotes: number; bills: number; supplierCreditNotes: number
  receivables: number; payables: number; openingBalanceTotal: number; clearingRemainder: number
  problems: string[]; warnings: string[]; ready: boolean
}

export interface Employee {
  id: number; fullName: string; idNumber?: string; tin?: string; sscNumber?: string; email?: string
  startDate: string; endDate?: string; monthlySalary: number
}
export interface PayslipRow {
  id: number; employeeId: number; employeeName: string; basic: number; additional: number; additionalDescription?: string
  taxable: number; paye: number; sscEmployee: number; sscEmployer: number; vetLevy: number; net: number; emailedAt?: string
}
export interface PayRun {
  id: number; periodEnd: string; paymentDate: string; status: string; taxYear: string; ratesVerified: boolean
  vetApplies: boolean; journalId?: number; gross: number; paye: number; sscEmployee: number; sscEmployer: number
  vetLevy: number; net: number; payslips: PayslipRow[]
}
export interface PayrollMonthlyReturn {
  periodEnd: string; employees: number; taxable: number; paye: number; sscEmployee: number; sscEmployer: number
  sscTotal: number; vetLevy: number
}

export interface TrackingOption { id: number; name: string; status: 'ACTIVE' | 'ARCHIVED' }
export interface TrackingCategory { id: number; name: string; slot: number; options: TrackingOption[] }
export interface BudgetSummary { id: number; name: string; yearStart: string }
export interface BudgetRow { accountId: number; code: string; name: string; type: string; months: number[] }
export interface Budget { id: number; name: string; yearStart: string; lines: BudgetRow[] }
export interface VarianceRow { accountId?: number; code?: string; name: string; budget: number; actual: number; variance: number; variancePercent?: number }
export interface VarianceReport {
  budgetName: string; from: string; to: string; income: VarianceRow[]; expenses: VarianceRow[]
  totalIncome: VarianceRow; totalExpenses: VarianceRow; netProfit: VarianceRow
}

export interface Item {
  id: number; code: string; name: string; tracked: boolean; salePrice?: number; salesAccountId?: number
  purchasePrice?: number; purchaseAccountId?: number; inventoryAccountId?: number; cogsAccountId?: number
  quantityOnHand: number; totalValue: number; averageCost?: number; status: 'ACTIVE' | 'ARCHIVED'
}
export interface StockMovement { id: number; date: string; kind: string; quantity: number; value: number; invoiceId?: number; note?: string }

export interface Project {
  id: number; contactId: number; contactName?: string; name: string; hourlyRate: number; estimate?: number
  deadline?: string; status: 'IN_PROGRESS' | 'CLOSED'; hoursLogged: number; unbilledValue: number
  profitability?: { invoiced: number; costs: number; profit: number; hoursLogged: number; billableHours: number
    unbilledHours: number; unbilledValue: number; estimateRemaining?: number }
}
export interface TimeEntry {
  id: number; projectId: number; userId: number; userName?: string; date: string; minutes: number; description: string
  billable: boolean; hourlyRate: number; value: number; invoiceId?: number; invoiceNumber?: string
}
