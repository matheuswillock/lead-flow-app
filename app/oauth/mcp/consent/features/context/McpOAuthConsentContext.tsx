"use client"

import { createContext, useContext, type ReactNode } from "react"

const McpOAuthConsentContext = createContext<{ initialized: boolean }>({ initialized: true })

export function McpOAuthConsentProvider({ children }: { children: ReactNode }) {
  return (
    <McpOAuthConsentContext.Provider value={{ initialized: true }}>
      {children}
    </McpOAuthConsentContext.Provider>
  )
}

export function useMcpOAuthConsentContext() {
  return useContext(McpOAuthConsentContext)
}
