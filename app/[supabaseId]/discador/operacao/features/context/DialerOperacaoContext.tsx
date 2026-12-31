"use client"

import { createContext, useContext, type ReactNode } from "react"
import { dialerOperacaoService } from "../services/DialerOperacaoService"
import type { IDialerOperacaoService } from "../services/IDialerOperacaoService"
import { useDialerOperacaoHook } from "./DialerOperacaoHook"
import type { DialerOperacaoContextValue } from "./DialerOperacaoTypes"

const DialerOperacaoContext = createContext<DialerOperacaoContextValue | undefined>(undefined)

interface DialerOperacaoProviderProps {
  readonly children: ReactNode
  readonly service?: IDialerOperacaoService
}

export function DialerOperacaoProvider({
  children,
  service = dialerOperacaoService,
}: DialerOperacaoProviderProps) {
  const value = useDialerOperacaoHook(service)

  return (
    <DialerOperacaoContext.Provider value={value}>
      {children}
    </DialerOperacaoContext.Provider>
  )
}

export function useDialerOperacaoContext(): DialerOperacaoContextValue {
  const ctx = useContext(DialerOperacaoContext)
  if (!ctx) {
    throw new Error(
      "useDialerOperacaoContext deve ser utilizado dentro de DialerOperacaoProvider.",
    )
  }
  return ctx
}
