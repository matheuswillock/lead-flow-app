"use client"

import { McpIntegration } from "../../../features/components/McpIntegration"
import { McpIntegrationProvider } from "../context/McpIntegrationContext"

export function McpIntegrationContainer({ supabaseId }: { supabaseId: string }) {
  return (
    <McpIntegrationProvider supabaseId={supabaseId}>
      <McpIntegration supabaseId={supabaseId} />
    </McpIntegrationProvider>
  )
}
