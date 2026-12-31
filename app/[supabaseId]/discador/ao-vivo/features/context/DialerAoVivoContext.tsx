"use client"

import { createContext, useContext, type ReactNode } from "react"
import { dialerAoVivoService } from "../services/DialerAoVivoService"
import type { IDialerAoVivoService } from "../services/IDialerAoVivoService"
import { useDialerAoVivoHook } from "./DialerAoVivoHook"
import type { DialerAoVivoContextValue } from "./DialerAoVivoTypes"

const DialerAoVivoContext = createContext<DialerAoVivoContextValue | undefined>(undefined)

interface DialerAoVivoProviderProps {
  readonly children: ReactNode
  readonly service?: IDialerAoVivoService
}

export function DialerAoVivoProvider({
  children,
  service = dialerAoVivoService,
}: DialerAoVivoProviderProps) {
  const value = useDialerAoVivoHook(service)

  return (
    <DialerAoVivoContext.Provider value={value}>
      {children}
    </DialerAoVivoContext.Provider>
  )
}

export function useDialerAoVivoContext(): DialerAoVivoContextValue {
  const ctx = useContext(DialerAoVivoContext)
  if (!ctx) {
    throw new Error("useDialerAoVivoContext deve ser utilizado dentro de DialerAoVivoProvider.")
  }
  return ctx
}
