"use client"

import { OAuthConsentClient } from "../../OAuthConsentClient"
import { McpOAuthConsentProvider } from "../context/McpOAuthConsentContext"

export function McpOAuthConsentContainer() {
  return (
    <McpOAuthConsentProvider>
      <OAuthConsentClient />
    </McpOAuthConsentProvider>
  )
}
