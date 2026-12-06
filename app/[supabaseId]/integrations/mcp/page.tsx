import type { Metadata } from "next"
import { McpIntegrationContainer } from "./features/container/McpIntegrationContainer"

export const metadata: Metadata = {
  title: "Corretor Studio MCP | Integrações",
}

export default async function IntegrationsMcpPage({
  params,
}: {
  params: Promise<{ supabaseId: string }>
}) {
  const { supabaseId } = await params
  return <McpIntegrationContainer supabaseId={supabaseId} />
}
