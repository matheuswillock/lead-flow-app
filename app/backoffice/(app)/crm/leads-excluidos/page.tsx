"use client"

import { Suspense } from "react"
import { CrmDeletedLeadsContainer } from "./features/container/BackofficeDeletedLeadsContainer"
import { CrmDeletedLeadsProvider } from "./features/context/BackofficeDeletedLeadsContext"

/** Leads excluídos do próprio backoffice (sem cliente). */
export default function BackofficeCrmDeletedLeadsPage() {
  return (
    <Suspense fallback={null}>
      <CrmDeletedLeadsProvider>
        <CrmDeletedLeadsContainer />
      </CrmDeletedLeadsProvider>
    </Suspense>
  )
}
