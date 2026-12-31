"use client"

import { createContext, useContext } from "react"
import { useTeamRegistrationState } from "./TeamRegistrationHook"
import type { TeamRegistrationState } from "./TeamRegistrationTypes"

const TeamRegistrationContext = createContext<TeamRegistrationState | undefined>(undefined)

export function TeamRegistrationProvider({ token, children }: { token: string; children: React.ReactNode }) {
  const value = useTeamRegistrationState(token)
  return <TeamRegistrationContext.Provider value={value}>{children}</TeamRegistrationContext.Provider>
}

export function useTeamRegistration(): TeamRegistrationState {
  const context = useContext(TeamRegistrationContext)
  if (!context) throw new Error("useTeamRegistration deve ser usado dentro de TeamRegistrationProvider")
  return context
}
