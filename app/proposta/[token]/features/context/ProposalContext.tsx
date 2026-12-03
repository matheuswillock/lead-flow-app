"use client"

import { createContext, type ReactNode } from "react"
import type { ProposalView } from "./ProposalTypes"

export const ProposalContext = createContext<ProposalView | null>(null)

interface ProposalProviderProps {
  proposal: ProposalView
  children: ReactNode
}

export function ProposalProvider({ proposal, children }: ProposalProviderProps) {
  return <ProposalContext.Provider value={proposal}>{children}</ProposalContext.Provider>
}
