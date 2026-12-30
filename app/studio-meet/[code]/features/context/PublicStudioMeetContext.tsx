"use client"

import { createContext, useContext, type ReactNode } from "react"

const PublicStudioMeetContext = createContext<{ code: string } | null>(null)

export function PublicStudioMeetProvider({ code, children }: { code: string; children: ReactNode }) {
  return (
    <PublicStudioMeetContext.Provider value={{ code }}>
      {children}
    </PublicStudioMeetContext.Provider>
  )
}

export function usePublicStudioMeet() {
  const ctx = useContext(PublicStudioMeetContext)
  if (!ctx) {
    throw new Error("usePublicStudioMeet deve ser usado dentro de PublicStudioMeetProvider.")
  }
  return ctx
}
