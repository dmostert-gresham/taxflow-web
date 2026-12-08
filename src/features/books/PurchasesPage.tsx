import { Invoices, BILLS } from './SalesPage'

/** Supplier bills and supplier credit notes — same screens as sales invoices, against Accounts Payable. */
export default function PurchasesPage() {
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">
        Enter supplier bills with their own invoice number as the reference, or capture a receipt (PDF or photo) and check what was read. Approved bills post to Accounts Payable
        and claim input VAT; pay them from Banking by matching the payment on your statement.
      </p>
      <Invoices mode={BILLS} />
    </div>
  )
}
