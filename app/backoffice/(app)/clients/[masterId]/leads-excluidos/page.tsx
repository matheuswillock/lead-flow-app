"use client"

import { Suspense } from "react"
import { useParams } from "next/navigation"
import { ClientDeletedLeadsContainer } from "./features/container/BackofficeDeletedLeadsContainer"
import { ClientDeletedLeadsProvider } from "./features/context/BackofficeDeletedLeadsContext"

/** Leads excluídos dos times de um cliente. Mostra o time de cada lead e restaura times excluídos. */
export default function BackofficeClientDeletedLeadsPage() {
  const { masterId } = useParams<{ masterId: string }>()
  return (
    <Suspense fallback={null}>
      <ClientDeletedLeadsProvider masterId={masterId}>
        <ClientDeletedLeadsContainer masterId={masterId} />
      </ClientDeletedLeadsProvider>
    </Suspense>
  )
}
