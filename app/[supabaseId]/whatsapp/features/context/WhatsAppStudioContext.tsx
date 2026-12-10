"use client"

import { createContext, useContext, type ReactNode } from "react"
import { useWhatsAppStudioHook } from "./WhatsAppStudioHook"

type WhatsAppStudioContextValue = ReturnType<typeof useWhatsAppStudioHook>

const WhatsAppStudioContext = createContext<WhatsAppStudioContextValue | null>(null)

export function WhatsAppStudioProvider({ children }: { children: ReactNode }) {
  const value = useWhatsAppStudioHook()
  return (
    <WhatsAppStudioContext.Provider value={value}>{children}</WhatsAppStudioContext.Provider>
  )
}

export function useWhatsAppStudioContext() {
  const context = useContext(WhatsAppStudioContext)
  if (!context) {
    throw new Error("useWhatsAppStudioContext deve ser usado dentro de WhatsAppStudioProvider")
  }
  return context
}
