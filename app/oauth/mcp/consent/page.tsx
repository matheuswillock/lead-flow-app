import { Suspense } from "react"
import type { Metadata } from "next"
import { McpOAuthConsentContainer } from "./features/container/McpOAuthConsentContainer"

export const metadata: Metadata = {
  title: "Autorizar acesso MCP | Corretor Studio",
  robots: { index: false, follow: false },
}

export default function McpOAuthConsentPage() {
  return (
    <Suspense fallback={null}>
      <McpOAuthConsentContainer />
    </Suspense>
  )
}
