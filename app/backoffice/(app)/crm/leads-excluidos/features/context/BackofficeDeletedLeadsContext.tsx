"use client"

import type { ReactNode } from "react"
import { BackofficeDeletedLeadsProvider } from "@/app/backoffice/features/deleted-leads/context/BackofficeDeletedLeadsContext"
import { crmDeletedLeadsService } from "../services/BackofficeDeletedLeadsService"
import { useCrmDeletedLeadsScope } from "./BackofficeDeletedLeadsHook"

/** Liga o escopo do CRM ao estado compartilhado da lixeira. */
export function CrmDeletedLeadsProvider({ children }: { children: ReactNode }) {
  const scope = useCrmDeletedLeadsScope()
  return (
    <BackofficeDeletedLeadsProvider scope={scope} service={crmDeletedLeadsService}>
      {children}
    </BackofficeDeletedLeadsProvider>
  )
}
