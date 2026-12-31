import { Badge } from "@/components/reui/badge"
import type { BackofficeClientInvoice } from "../context/BackofficeClientDetailsTypes"
import { INVOICE_STATUS_PRESENTATION } from "../utils/invoicePresentation"

export function InvoiceStatusBadge({ status }: { status: BackofficeClientInvoice["status"] }) {
  const { label, className } = INVOICE_STATUS_PRESENTATION[status] ?? INVOICE_STATUS_PRESENTATION.UNKNOWN
  return (
    <Badge variant="outline" className={className}>
      {label}
    </Badge>
  )
}
