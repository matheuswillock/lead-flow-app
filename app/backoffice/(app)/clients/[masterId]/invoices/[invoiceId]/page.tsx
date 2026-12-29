"use client"

import { useParams } from "next/navigation"
import { BackofficeClientInvoiceDetailsProvider } from "./features/context/BackofficeClientInvoiceDetailsContext"
import { BackofficeClientInvoiceDetailsContainer } from "./features/container/BackofficeClientInvoiceDetailsContainer"
import { BackofficeClientInvoiceDetailsService } from "./features/services/BackofficeClientInvoiceDetailsService"

const service = new BackofficeClientInvoiceDetailsService()

export default function BackofficeClientInvoiceDetailsPage() {
  const params = useParams()
  const masterId = params.masterId as string
  // Os ids têm `:`, que chega codificado do segmento da URL.
  const invoiceId = decodeURIComponent(params.invoiceId as string)

  return (
    <BackofficeClientInvoiceDetailsProvider
      masterId={masterId}
      invoiceId={invoiceId}
      service={service}
    >
      <BackofficeClientInvoiceDetailsContainer />
    </BackofficeClientInvoiceDetailsProvider>
  )
}
