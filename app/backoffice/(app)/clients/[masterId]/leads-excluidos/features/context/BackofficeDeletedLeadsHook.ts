"use client"

import { useMemo } from "react"
import type { BackofficeDeletedLeadsScope } from "@/app/backoffice/features/deleted-leads/context/BackofficeDeletedLeadsTypes"

/** Escopo desta página: os leads de estúdio dos times de um cliente. */
export function useClientDeletedLeadsScope(masterId: string): BackofficeDeletedLeadsScope {
  return useMemo(() => ({ kind: "client", masterId }), [masterId])
}
