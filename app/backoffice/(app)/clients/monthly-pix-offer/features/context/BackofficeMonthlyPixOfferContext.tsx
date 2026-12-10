"use client"

import { createContext, useContext, type ReactNode } from "react"
import { backofficeMonthlyPixOfferService } from "../services/BackofficeMonthlyPixOfferService"
import type { IBackofficeMonthlyPixOfferService } from "../services/IBackofficeMonthlyPixOfferService"
import { useBackofficeMonthlyPixOfferHook } from "./BackofficeMonthlyPixOfferHook"
import type { IBackofficeMonthlyPixOfferContext } from "./BackofficeMonthlyPixOfferTypes"

const BackofficeMonthlyPixOfferContext =
  createContext<IBackofficeMonthlyPixOfferContext | null>(null)

export function BackofficeMonthlyPixOfferProvider({
  children,
  service = backofficeMonthlyPixOfferService,
}: {
  children: ReactNode
  service?: IBackofficeMonthlyPixOfferService
}) {
  const value = useBackofficeMonthlyPixOfferHook(service)
  return (
    <BackofficeMonthlyPixOfferContext.Provider value={value}>
      {children}
    </BackofficeMonthlyPixOfferContext.Provider>
  )
}

export function useBackofficeMonthlyPixOfferContext() {
  const context = useContext(BackofficeMonthlyPixOfferContext)
  if (!context) {
    throw new Error(
      "useBackofficeMonthlyPixOfferContext must be used within BackofficeMonthlyPixOfferProvider",
    )
  }
  return context
}
