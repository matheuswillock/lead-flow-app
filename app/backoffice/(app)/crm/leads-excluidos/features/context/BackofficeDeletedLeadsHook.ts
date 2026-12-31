"use client"

import { useMemo } from "react"
import type { BackofficeDeletedLeadsScope } from "@/app/backoffice/features/deleted-leads/context/BackofficeDeletedLeadsTypes"

/** Escopo desta página: os leads do próprio backoffice (kind=backoffice). */
export function useCrmDeletedLeadsScope(): BackofficeDeletedLeadsScope {
  return useMemo(() => ({ kind: "crm" }), [])
}
