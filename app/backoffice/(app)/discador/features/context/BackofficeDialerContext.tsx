"use client"

import { createContext, useContext, type ReactNode } from "react"
import { backofficeDialerService } from "../services/BackofficeDialerService"
import type { IBackofficeDialerService } from "../services/IBackofficeDialerService"
import { useBackofficeDialerHook } from "./BackofficeDialerHook"
import type { BackofficeDialerContextValue } from "./BackofficeDialerTypes"

const BackofficeDialerContext = createContext<BackofficeDialerContextValue | undefined>(undefined)

interface BackofficeDialerProviderProps {
  readonly children: ReactNode
  readonly service?: IBackofficeDialerService
}

export function BackofficeDialerProvider({
  children,
  service = backofficeDialerService,
}: BackofficeDialerProviderProps) {
  const value = useBackofficeDialerHook(service)

  return (
    <BackofficeDialerContext.Provider value={value}>
      {children}
    </BackofficeDialerContext.Provider>
  )
}

export function useBackofficeDialerContext(): BackofficeDialerContextValue {
  const ctx = useContext(BackofficeDialerContext)
  if (!ctx) {
    throw new Error("useBackofficeDialerContext deve ser usado dentro de BackofficeDialerProvider.")
  }
  return ctx
}
