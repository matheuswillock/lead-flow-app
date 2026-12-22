"use client"

import type { ReactNode } from "react"
import { BackofficeDeletedLeadsProvider } from "@/app/backoffice/features/deleted-leads/context/BackofficeDeletedLeadsContext"
import { clientDeletedLeadsService } from "../services/BackofficeDeletedLeadsService"
import { useClientDeletedLeadsScope } from "./BackofficeDeletedLeadsHook"

/** Liga o escopo do cliente ao estado compartilhado da lixeira. */
export function ClientDeletedLeadsProvider({ masterId, children }: { masterId: string; children: ReactNode }) {
  const scope = useClientDeletedLeadsScope(masterId)
  return (
    <BackofficeDeletedLeadsProvider scope={scope} service={clientDeletedLeadsService}>
      {children}
    </BackofficeDeletedLeadsProvider>
  )
}
