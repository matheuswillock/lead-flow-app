"use client"

import { BackofficeExemptProvider } from "./features/context/BackofficeExemptContext"
import { BackofficeExemptService } from "./features/services/BackofficeExemptService"
import { BackofficeExemptContainer } from "./features/container/BackofficeExemptContainer"

const exemptService = new BackofficeExemptService("EXEMPT")

export default function BackofficeExemptFeaturesPage() {
  return (
    <BackofficeExemptProvider betaService={exemptService}>
      <BackofficeExemptContainer grantType="EXEMPT" />
    </BackofficeExemptProvider>
  )
}
