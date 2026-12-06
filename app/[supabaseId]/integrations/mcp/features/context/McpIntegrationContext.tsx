"use client"

import { createContext, useContext, type ReactNode } from "react"

type McpIntegrationContextValue = {
  supabaseId: string
}

const McpIntegrationContext = createContext<McpIntegrationContextValue | null>(null)

export function McpIntegrationProvider({
  supabaseId,
  children,
}: {
  supabaseId: string
  children: ReactNode
}) {
  return (
    <McpIntegrationContext.Provider value={{ supabaseId }}>
      {children}
    </McpIntegrationContext.Provider>
  )
}

export function useMcpIntegrationContext() {
  const ctx = useContext(McpIntegrationContext)
  if (!ctx) {
    throw new Error("useMcpIntegrationContext deve ser usado dentro de McpIntegrationProvider")
  }
  return ctx
}
