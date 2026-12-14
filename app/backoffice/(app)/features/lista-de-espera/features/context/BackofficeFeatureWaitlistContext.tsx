"use client"

import { createContext, useContext, type ReactNode } from "react"
import type { IBackofficeFeatureWaitlistService } from "../services/IBackofficeFeatureWaitlistService"
import { backofficeFeatureWaitlistService } from "../services/BackofficeFeatureWaitlistService"
import {
  useBackofficeFeatureWaitlistHook,
  type BackofficeFeatureWaitlistHookValue,
} from "./BackofficeFeatureWaitlistHook"

const BackofficeFeatureWaitlistContext = createContext<
  BackofficeFeatureWaitlistHookValue | undefined
>(undefined)

interface ProviderProps {
  children: ReactNode
  waitlistService?: IBackofficeFeatureWaitlistService
}

export function BackofficeFeatureWaitlistProvider({
  children,
  waitlistService = backofficeFeatureWaitlistService,
}: ProviderProps) {
  const value = useBackofficeFeatureWaitlistHook(waitlistService)

  return (
    <BackofficeFeatureWaitlistContext.Provider value={value}>
      {children}
    </BackofficeFeatureWaitlistContext.Provider>
  )
}

export function useBackofficeFeatureWaitlist() {
  const context = useContext(BackofficeFeatureWaitlistContext)
  if (!context) {
    throw new Error(
      "useBackofficeFeatureWaitlist must be used inside BackofficeFeatureWaitlistProvider"
    )
  }
  return context
}
