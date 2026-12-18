"use client"

import { RefreshCw } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Skeleton } from "@/components/reui/skeleton"
import type { TeamMcpGrantItem } from "../services/mcpIntegrationService"
import {
  clientDisplayName,
  formatLastUsedRelative,
  summarizeScopes,
} from "../utils/mcpGrantsView"
import { McpRevokeDialog } from "./McpRevokeDialog"
import { McpEmptyState } from "./McpEmptyState"

type McpConnectionsPanelProps = {
  grants: TeamMcpGrantItem[]
  loading: boolean
  error: string | null
  revokingId: string | null
  onReload: () => void
  onRevoke: (grantId: string) => Promise<void>
  onShowInstall: () => void
}

export function McpConnectionsPanel({
  grants,
  loading,
  error,
  revokingId,
  onReload,
  onRevoke,
  onShowInstall,
}: McpConnectionsPanelProps) {
  return (
    <section aria-labelledby="mcp-connections-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="space-y-1">
          <h2 id="mcp-connections-heading" className="text-base font-semibold">
            Assistentes conectados neste time
          </h2>
          <p className="text-pretty text-sm text-muted-foreground">
            Revogue um acesso se não reconhecer o assistente conectado.
          </p>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={onReload} disabled={loading}>
          <RefreshCw className={`mr-1.5 size-4 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </div>

      {loading && (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )}

      {!loading && error && (
        <div className="flex items-center justify-between gap-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          <span>{error}</span>
          <Button type="button" size="sm" variant="outline" onClick={onReload}>
            Tentar novamente
          </Button>
        </div>
      )}

      {!loading && !error && grants.length === 0 && (
        <McpEmptyState onShowInstall={onShowInstall} />
      )}

      {!loading && !error && grants.length > 0 && (
        <ul className="divide-y border-y">
          {grants.map((grant) => (
            <li key={grant.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <p className="break-words font-medium text-foreground">{clientDisplayName(grant)}</p>
                <p className="text-sm text-muted-foreground">{summarizeScopes(grant.scopes) || "Sem permissões"}</p>
                <p className="text-xs text-muted-foreground">
                  Autorizado por {grant.profileName || grant.profileEmail || "usuário"} ·{" "}
                  {formatLastUsedRelative(grant.lastUsedAt)}
                </p>
              </div>
              <McpRevokeDialog
                clientName={clientDisplayName(grant)}
                disabled={revokingId === grant.id}
                revoking={revokingId === grant.id}
                onConfirm={() => onRevoke(grant.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
