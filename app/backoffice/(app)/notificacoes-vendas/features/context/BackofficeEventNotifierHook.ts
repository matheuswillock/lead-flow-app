"use client"

import { useContext } from "react"
import { BackofficeEventNotifierContext } from "./BackofficeEventNotifierContext"

export function useBackofficeEventNotifier() {
  const context = useContext(BackofficeEventNotifierContext)
  if (!context) {
    throw new Error(
      "useBackofficeEventNotifier deve ser usado dentro de BackofficeEventNotifierProvider"
    )
  }
  return context
}
