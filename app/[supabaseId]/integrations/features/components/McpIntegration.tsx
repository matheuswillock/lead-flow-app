"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ExternalLink } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"
import { useFeatureAccess } from "@/app/context/FeatureAccessContext"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import {
  listTeamMcpGrants,
  revokeTeamMcpGrant,
  type TeamMcpGrantItem,
} from "../services/mcpIntegrationService"
import { McpConnectionsPanel } from "./McpConnectionsPanel"
import { McpInstallPanel } from "./McpInstallPanel"
import { McpMembersPanel } from "./McpMembersPanel"

type McpIntegrationProps = {
  supabaseId: string
}

type McpTab = "instalar" | "conexoes" | "membros"

const TAB_VALUES: readonly McpTab[] = ["instalar", "conexoes", "membros"]

function isMcpTab(value: string | null): value is McpTab {
  return value !== null && (TAB_VALUES as readonly string[]).includes(value)
}

function connectedLabel(count: number): string {
  if (count === 0) return "Nenhum assistente conectado"
  if (count === 1) return "1 assistente conectado"
  return `${count} assistentes conectados`
}

export function McpIntegration({ supabaseId }: McpIntegrationProps) {
  const { hasAccess, isBeta, showsBetaLabel } = useFeatureAccess()
  const hasMcpAccess = hasAccess(FEATURE_SLUGS.STUDIO_MCP)
  const showBetaBadge = showsBetaLabel(FEATURE_SLUGS.STUDIO_MCP) || isBeta(FEATURE_SLUGS.STUDIO_MCP)

  const [origin, setOrigin] = useState("https://app.corretorstudio.com")
  const [grants, setGrants] = useState<TeamMcpGrantItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [forbidden, setForbidden] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [tab, setTab] = useState<McpTab>("instalar")
  const tabResolved = useRef(false)

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin)
    }
  }, [])

  const loadGrants = useCallback(async () => {
    setLoading(true)
    setError(null)
    const result = await listTeamMcpGrants()
    setForbidden(result.forbidden === true)
    if (!result.ok && result.forbidden !== true) {
      setError("Não foi possível carregar as conexões. Verifique sua conexão e tente de novo.")
    }
    setGrants(result.ok ? result.grants : [])
    setLoading(false)
  }, [])

  useEffect(() => {
    if (hasMcpAccess) {
      void loadGrants()
    } else {
      setLoading(false)
    }
  }, [hasMcpAccess, loadGrants])

  // Abas de gestão só existem para dono da conta e manager; o servidor responde 403 para os demais.
  const showManageTabs = !loading && !forbidden

  useEffect(() => {
    if (loading || tabResolved.current) return
    tabResolved.current = true
    const requested = new URLSearchParams(window.location.search).get("aba")
    if (!showManageTabs) {
      setTab("instalar")
    } else if (isMcpTab(requested)) {
      setTab(requested)
    } else {
      setTab(grants.length > 0 ? "conexoes" : "instalar")
    }
  }, [loading, showManageTabs, grants.length])

  function handleTabChange(value: string) {
    if (!isMcpTab(value)) return
    setTab(value)
    const url = new URL(window.location.href)
    url.searchParams.set("aba", value)
    window.history.replaceState(null, "", url.toString())
  }

  const mcpEndpoint = `${origin}/api/mcp`
  const wellKnownUrl = `${origin}/.well-known/oauth-protected-resource`
  const authServerUrl = `${origin}/.well-known/oauth-authorization-server`

  async function handleCopy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      toast.success("Copiado para a área de transferência.")
    } catch {
      toast.error("Não foi possível copiar automaticamente.")
      throw new Error("copy-failed")
    }
  }

  async function handleRevoke(grantId: string) {
    setRevokingId(grantId)
    const res = await revokeTeamMcpGrant(grantId)
    setRevokingId(null)
    if (!res.ok) {
      toast.error(res.error ?? "Erro ao revogar conexão.")
      return
    }
    toast.success("Acesso revogado. O assistente perdeu acesso ao time.")
    await loadGrants()
  }

  if (!hasMcpAccess) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-6">
        <Link
          href={`/${supabaseId}/integrations`}
          className="inline-flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Voltar para Integrações
        </Link>
        <div className="border-t pt-6">
          <h1 className="text-xl font-semibold">Recurso não incluído no seu plano</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O Corretor Studio MCP exige o recurso habilitado no plano atual do seu time.
          </p>
          <Button className="mt-4" asChild>
            <Link href={`/${supabaseId}/subscription`}>Ver planos disponíveis</Link>
          </Button>
        </div>
      </div>
    )
  }

  const geminiSnippet = JSON.stringify({ mcpServers: { "corretor-studio": { serverUrl: mcpEndpoint } } }, null, 2)
  const cursorSnippet = JSON.stringify({ mcpServers: { "corretor-studio": { url: mcpEndpoint } } }, null, 2)

  const installPanel = (
    <McpInstallPanel
      mcpEndpoint={mcpEndpoint}
      geminiSnippet={geminiSnippet}
      cursorSnippet={cursorSnippet}
      wellKnownUrl={wellKnownUrl}
      authServerUrl={authServerUrl}
      onCopy={handleCopy}
    />
  )

  const showInstall = () => handleTabChange("instalar")

  return (
    <div className="flex w-full flex-col gap-10 p-6">
      <header className="flex flex-col gap-4 border-b pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <Link
            href={`/${supabaseId}/integrations`}
            className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Voltar para Integrações
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">Corretor Studio MCP</h1>
            {showBetaBadge && <Badge variant="default">Beta</Badge>}
            {showManageTabs && !error && (
              <span className="text-pretty text-sm tabular-nums text-muted-foreground">
                {connectedLabel(grants.length)}
              </span>
            )}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Conecte uma IA como Claude ou ChatGPT ao seu time para consultar e atualizar leads, agenda e simulações. A
            IA acessa somente os times que você autorizar.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/llm" target="_blank" rel="noopener noreferrer">
            Ver página pública
            <ExternalLink className="ml-2 size-4" />
          </Link>
        </Button>
      </header>

      {showManageTabs ? (
        <Tabs value={tab} onValueChange={handleTabChange} className="w-full">
          <TabsList className="grid h-auto w-full grid-cols-3 gap-1.5 sm:inline-flex sm:w-auto">
            <TabsTrigger value="instalar">Instalar</TabsTrigger>
            <TabsTrigger value="conexoes">Conexões</TabsTrigger>
            <TabsTrigger value="membros">Membros</TabsTrigger>
          </TabsList>

          <TabsContent value="instalar" className="mt-8">
            {installPanel}
          </TabsContent>

          <TabsContent value="conexoes" className="mt-8">
            <McpConnectionsPanel
              grants={grants}
              loading={loading}
              error={error}
              revokingId={revokingId}
              onReload={loadGrants}
              onRevoke={handleRevoke}
              onShowInstall={showInstall}
            />
          </TabsContent>

          <TabsContent value="membros" className="mt-8">
            <McpMembersPanel
              grants={grants}
              loading={loading}
              error={error}
              revokingId={revokingId}
              onReload={loadGrants}
              onRevoke={handleRevoke}
              onShowInstall={showInstall}
            />
          </TabsContent>
        </Tabs>
      ) : (
        installPanel
      )}
    </div>
  )
}
