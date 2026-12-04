"use client"

import { useContext } from "react"
import { BackofficeProposalsContext } from "./BackofficeProposalsContext"

export function useBackofficeProposals() {
  const ctx = useContext(BackofficeProposalsContext)
  if (!ctx) {
    throw new Error("useBackofficeProposals deve ser usado dentro de BackofficeProposalsProvider")
  }
  return ctx
}
