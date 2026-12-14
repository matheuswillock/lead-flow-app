"use client"

import { createContext, useContext, type ReactNode } from "react"

const LlmDiscoveryContext = createContext<{ ready: boolean }>({ ready: true })

export function LlmDiscoveryProvider({ children }: { children: ReactNode }) {
  return (
    <LlmDiscoveryContext.Provider value={{ ready: true }}>
      {children}
    </LlmDiscoveryContext.Provider>
  )
}

export function useLlmDiscoveryContext() {
  return useContext(LlmDiscoveryContext)
}
