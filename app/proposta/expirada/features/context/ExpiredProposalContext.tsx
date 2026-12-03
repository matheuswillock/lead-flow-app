"use client"

import { createContext, type ReactNode } from "react"
import type { ExpiredProposalContextValue } from "./ExpiredProposalTypes"

export const ExpiredProposalContext = createContext<ExpiredProposalContextValue | null>(null)

export function ExpiredProposalProvider({
  whatsappUrl,
  children,
}: {
  whatsappUrl: string
  children: ReactNode
}) {
  return (
    <ExpiredProposalContext.Provider value={{ whatsappUrl }}>
      {children}
    </ExpiredProposalContext.Provider>
  )
}
