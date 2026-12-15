"use client"

import { BackofficeProposalsProvider } from "./features/context/BackofficeProposalsContext"
import { BackofficeProposalsContainer } from "./features/container/BackofficeProposalsContainer"
import { backofficeProposalsService } from "./features/services/BackofficeProposalsService"

export default function BackofficeProposalsPage() {
  return (
    <BackofficeProposalsProvider service={backofficeProposalsService}>
      <BackofficeProposalsContainer />
    </BackofficeProposalsProvider>
  )
}
