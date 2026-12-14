"use client"

import { createContext, useContext, type ReactNode } from "react"
import { useFeatureWaitlistHook } from "./FeatureWaitlistHook"
import type { FeatureWaitlistContextValue } from "./FeatureWaitlistTypes"

const FeatureWaitlistContext = createContext<FeatureWaitlistContextValue | undefined>(undefined)

interface FeatureWaitlistProviderProps {
  featureSlug: string
  children: ReactNode
}

export function FeatureWaitlistProvider({
  featureSlug,
  children,
}: FeatureWaitlistProviderProps) {
  const value = useFeatureWaitlistHook({ featureSlug })

  return (
    <FeatureWaitlistContext.Provider value={value}>
      {children}
    </FeatureWaitlistContext.Provider>
  )
}

export function useFeatureWaitlistContext(): FeatureWaitlistContextValue {
  const context = useContext(FeatureWaitlistContext)
  if (!context) {
    throw new Error("useFeatureWaitlistContext must be used inside FeatureWaitlistProvider")
  }
  return context
}
