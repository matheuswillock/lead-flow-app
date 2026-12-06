"use client"

import type { ReactNode } from "react"
import { LlmDiscoveryProvider } from "../context/LlmDiscoveryContext"

export function LlmDiscoveryContainer({ children }: { children: ReactNode }) {
  return <LlmDiscoveryProvider>{children}</LlmDiscoveryProvider>
}
