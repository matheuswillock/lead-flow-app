"use client"

import { createContext, useContext, type ReactNode } from "react"
import type { IBackofficeDeletedLeadsService } from "../services/IBackofficeDeletedLeadsService"
import type { BackofficeDeletedLeadsScope } from "./BackofficeDeletedLeadsTypes"
import { useBackofficeDeletedLeadsHook, type BackofficeDeletedLeadsHookValue } from "./BackofficeDeletedLeadsHook"

const BackofficeDeletedLeadsContext = createContext<BackofficeDeletedLeadsHookValue | undefined>(undefined)

export function BackofficeDeletedLeadsProvider({
  scope,
  service,
  children,
}: {
  scope: BackofficeDeletedLeadsScope
  service: IBackofficeDeletedLeadsService
  children: ReactNode
}) {
  const value = useBackofficeDeletedLeadsHook(scope, service)
  return <BackofficeDeletedLeadsContext.Provider value={value}>{children}</BackofficeDeletedLeadsContext.Provider>
}

export function useBackofficeDeletedLeadsContext(): BackofficeDeletedLeadsHookValue {
  const ctx = useContext(BackofficeDeletedLeadsContext)
  if (!ctx) throw new Error("useBackofficeDeletedLeadsContext deve ser usado dentro de BackofficeDeletedLeadsProvider")
  return ctx
}
