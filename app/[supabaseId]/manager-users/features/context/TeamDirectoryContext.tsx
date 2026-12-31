"use client"

import { createContext, useContext } from "react"
import { useTeamDirectoryState } from "./TeamDirectoryHook"
import type { TeamDirectoryContextValue } from "./TeamDirectoryTypes"

const TeamDirectoryContext = createContext<TeamDirectoryContextValue | undefined>(undefined)

export function TeamDirectoryProvider({ children }: { children: React.ReactNode }) {
  const value = useTeamDirectoryState()
  return <TeamDirectoryContext.Provider value={value}>{children}</TeamDirectoryContext.Provider>
}

export function useTeamDirectory(): TeamDirectoryContextValue {
  const context = useContext(TeamDirectoryContext)
  if (!context) throw new Error("useTeamDirectory deve ser usado dentro de TeamDirectoryProvider")
  return context
}
