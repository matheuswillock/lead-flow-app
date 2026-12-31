"use client"

import { createContext, useContext, type ReactNode } from "react"
import { dialerDesempenhoService } from "../services/DialerDesempenhoService"
import type { IDialerDesempenhoService } from "../services/IDialerDesempenhoService"
import { useDialerDesempenhoHook } from "./DialerDesempenhoHook"
import type { DialerDesempenhoContextValue } from "./DialerDesempenhoTypes"

const DialerDesempenhoContext = createContext<DialerDesempenhoContextValue | undefined>(undefined)

interface DialerDesempenhoProviderProps {
  readonly children: ReactNode
  readonly service?: IDialerDesempenhoService
}

export function DialerDesempenhoProvider({
  children,
  service = dialerDesempenhoService,
}: DialerDesempenhoProviderProps) {
  const value = useDialerDesempenhoHook(service)

  return (
    <DialerDesempenhoContext.Provider value={value}>
      {children}
    </DialerDesempenhoContext.Provider>
  )
}

export function useDialerDesempenhoContext(): DialerDesempenhoContextValue {
  const ctx = useContext(DialerDesempenhoContext)
  if (!ctx) {
    throw new Error(
      "useDialerDesempenhoContext deve ser utilizado dentro de DialerDesempenhoProvider.",
    )
  }
  return ctx
}
