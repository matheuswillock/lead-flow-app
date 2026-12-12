"use client"

import { createContext, useContext, type ReactNode } from "react"
import { useBackofficeWhatsAppStudioHook } from "./BackofficeWhatsAppStudioHook"

type BackofficeWhatsAppStudioContextValue = ReturnType<typeof useBackofficeWhatsAppStudioHook>

const BackofficeWhatsAppStudioContext = createContext<BackofficeWhatsAppStudioContextValue | null>(
  null,
)

export function BackofficeWhatsAppStudioProvider({ children }: { children: ReactNode }) {
  const value = useBackofficeWhatsAppStudioHook()
  return (
    <BackofficeWhatsAppStudioContext.Provider value={value}>
      {children}
    </BackofficeWhatsAppStudioContext.Provider>
  )
}

export function useBackofficeWhatsAppStudioContext() {
  const context = useContext(BackofficeWhatsAppStudioContext)
  if (!context) {
    throw new Error(
      "useBackofficeWhatsAppStudioContext must be used inside BackofficeWhatsAppStudioProvider",
    )
  }
  return context
}
