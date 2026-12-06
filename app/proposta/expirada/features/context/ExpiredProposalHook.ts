"use client"

import { useContext } from "react"
import { ExpiredProposalContext } from "./ExpiredProposalContext"

export function useExpiredProposal() {
  const ctx = useContext(ExpiredProposalContext)
  if (!ctx) {
    throw new Error("useExpiredProposal deve ser usado dentro de ExpiredProposalProvider")
  }
  return ctx
}
