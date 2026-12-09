"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Bot, Check, Copy, ExternalLink, RefreshCw, ShieldCheck, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useFeatureAccess } from "@/app/context/FeatureAccessContext"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import {
  listTeamMcpGrants,
  revokeTeamMcpGrant,
  type TeamMcpGrantItem,
} from "../services/mcpIntegrationService"

type McpIntegrationProps = {
  supabaseId: string
}

const STUDIO_TOOLS_SUMMARY = [
  { name: "studio_list_my_teams", domain: "Time", desc: "Retorna o time autorizado no token OAuth" },
  { name: "studio_create_lead", domain: "CRM", desc: "Cria um novo lead no funil do time" },
  { name: "studio_get_lead", domain: "CRM", desc: "Consulta status e detalhes de um lead" },
  { name: "studio_update_lead", domain: "CRM", desc: "Atualiza nome, e-mail ou telefone de um lead" },
  { name: "studio_delete_lead", domain: "CRM", desc: "Exclui um lead com confirmação explícita e registro de auditoria" },
  { name: "studio_list_leads", domain: "CRM", desc: "Lista leads do time com paginação e filtros" },
  { name: "studio_list_available_slots", domain: "Calendário", desc: "Consulta horários disponíveis dos closers" },
  { name: "studio_list_meetings", domain: "Calendário", desc: "Lista agendamentos do time por período" },
  { name: "studio_schedule_meeting", domain: "Calendário", desc: "Agenda reunião para um lead" },
  { name: "studio_update_meeting", domain: "Calendário", desc: "Atualiza ou reagenda reunião existente" },
  { name: "studio_cancel_meeting", domain: "Calendário", desc: "Cancela agendamento ativo de um lead" },
  { name: "studio_simulate_plans", domain: "Simulador", desc: "Simula planos de saúde por UF e faixas etárias" },
  { name: "studio_search_plan_providers", domain: "Simulador", desc: "Busca hospitais e laboratórios credenciados" },
  { name: "studio_get_plan_table_detail", domain: "Simulador", desc: "Consulta regras e rede de uma tabela" },
]

export function McpIntegration({ supabaseId }: McpIntegrationProps) {
  const { hasAccess, isBeta, showsBetaLabel } = useFeatureAccess()
  const hasMcpAccess = hasAccess(FEATURE_SLUGS.STUDIO_MCP)
  const showBetaBadge = showsBetaLabel(FEATURE_SLUGS.STUDIO_MCP) || isBeta(FEATURE_SLUGS.STUDIO_MCP)

  const [origin, setOrigin] = useState("https://app.corretorstudio.com")
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [grants, setGrants] = useState<TeamMcpGrantItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [revokingId, setRevokingId] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin)
    }
  }, [])

  const loadGrants = useCallback(async () => {
    setLoading(true)
    setError(null)
    const result = await listTeamMcpGrants()
    if (!result.ok) {
      setError(result.error ?? "Erro ao carregar conexões.")
      setGrants([])
    } else {
      setGrants(result.grants)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (hasMcpAccess) {
      void loadGrants()
    } else {
      setLoading(false)
    }
  }, [hasMcpAccess, loadGrants])

  const mcpEndpoint = `${origin}/api/mcp`
  const wellKnownUrl = `${origin}/.well-known/oauth-protected-resource`

  async function handleCopy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      toast.success("Copiado para a área de transferência.")
      setTimeout(() => setCopiedKey(null), 2000)
    } catch {
      toast.error("Não foi possível copiar automaticamente.")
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
    toast.success("Conexão MCP revogada.")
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
          <h1 className="text-xl font-semibold">Corretor Studio MCP bloqueado</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Esta funcionalidade exige acesso ao recurso Corretor Studio MCP no seu plano atual.
          </p>
          <Button className="mt-4" asChild>
            <Link href={`/${supabaseId}/subscription`}>Ver planos disponíveis</Link>
          </Button>
        </div>
      </div>
    )
  }

  const geminiSnippet = JSON.stringify(
    {
      mcpServers: {
        "corretor-studio": {
          serverUrl: mcpEndpoint,
        },
      },
    },
    null,
    2
  )

  const cursorSnippet = JSON.stringify(
    {
      mcpServers: {
        "corretor-studio": {
          url: mcpEndpoint,
        },
      },
    },
    null,
    2
  )

  return (
    <div className="flex w-full flex-col gap-8 p-6">
      <header className="flex flex-col gap-3 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href={`/${supabaseId}/integrations`}
            className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Voltar para Integrações
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Corretor Studio MCP</h1>
            {showBetaBadge && <Badge variant="default">Beta</Badge>}
            <Badge variant="secondary">OAuth 2.1 (PKCE + DCR)</Badge>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Conecte assistentes de IA ao seu time para consultar e operar CRM, Agenda e Simulador de Planos com isolamento estrito por time.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/llm" target="_blank" rel="noopener noreferrer">
            Página pública LLM / Discovery
            <ExternalLink className="ml-2 size-4" />
          </Link>
        </Button>
      </header>

      <div className="grid gap-10 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          <section aria-labelledby="mcp-connect-heading" className="space-y-4">
            <div>
              <h2 id="mcp-connect-heading" className="text-base font-semibold">
                Como conectar por assistente de IA
              </h2>
              <p className="text-sm text-muted-foreground">
                Selecione o cliente desejado e siga as instruções de conexão OAuth 2.1.
              </p>
            </div>

            <Tabs defaultValue="gemini" className="w-full">
              <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4">
                <TabsTrigger value="gemini">Gemini (Antigravity)</TabsTrigger>
                <TabsTrigger value="claude">Claude</TabsTrigger>
                <TabsTrigger value="gpt">ChatGPT (GPT)</TabsTrigger>
                <TabsTrigger value="others">Outros / Cursor</TabsTrigger>
              </TabsList>

              <TabsContent value="gemini" className="mt-4 space-y-3">
                <ol className="list-inside list-decimal space-y-1.5 text-sm text-muted-foreground">
                  <li>No Antigravity / Gemini, abra <strong>Manage MCP Servers</strong> e edite a configuração.</li>
                  <li>Adicione o endpoint HTTP do Corretor Studio:</li>
                </ol>
                <div className="rounded-md bg-muted/40 p-3.5">
                  <pre className="overflow-x-auto text-xs font-mono text-foreground">{geminiSnippet}</pre>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-2.5"
                    onClick={() => handleCopy("gemini", geminiSnippet)}
                  >
                    {copiedKey === "gemini" ? <Check className="mr-1.5 size-4" /> : <Copy className="mr-1.5 size-4" />}
                    Copiar JSON Gemini
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Ao conectar pela primeira vez, conclua o login OAuth 2.1 e selecione o time desejado.
                </p>
              </TabsContent>

              <TabsContent value="claude" className="mt-4 space-y-2.5 text-sm text-muted-foreground">
                <ol className="list-inside list-decimal space-y-1.5">
                  <li>No Claude (Web/Desktop), acesse <strong>Settings → Connectors → Add custom connector</strong>.</li>
                  <li>Informe o nome <strong>Corretor Studio MCP</strong> e cole a URL <code className="text-foreground">{mcpEndpoint}</code>.</li>
                  <li>Clique em <strong>Connect</strong>: o fluxo OAuth 2.1 (PKCE + DCR) abrirá automaticamente para você escolher o time.</li>
                </ol>
              </TabsContent>

              <TabsContent value="gpt" className="mt-4 space-y-2.5 text-sm text-muted-foreground">
                <ol className="list-inside list-decimal space-y-1.5">
                  <li>No ChatGPT, abra <strong>Settings → Connectors / Apps → Create</strong>.</li>
                  <li>Selecione transporte <strong>Streamable HTTP</strong> e informe <code className="text-foreground">{mcpEndpoint}</code>.</li>
                  <li>Escolha autenticação <strong>OAuth</strong>; a descoberta ocorre via <code className="text-foreground">/.well-known/oauth-authorization-server</code>.</li>
                </ol>
              </TabsContent>

              <TabsContent value="others" className="mt-4 space-y-3">
                <p className="text-sm text-muted-foreground">
                  Para Cursor, Windsurf ou clientes compatíveis com <code className="text-foreground">mcp.json</code> (Streamable HTTP + OAuth 2.1):
                </p>
                <div className="rounded-md bg-muted/40 p-3.5">
                  <pre className="overflow-x-auto text-xs font-mono text-foreground">{cursorSnippet}</pre>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-2.5"
                    onClick={() => handleCopy("cursor", cursorSnippet)}
                  >
                    {copiedKey === "cursor" ? <Check className="mr-1.5 size-4" /> : <Copy className="mr-1.5 size-4" />}
                    Copiar mcp.json
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Para testes locais via CLI: <code>npx @modelcontextprotocol/inspector</code>
                </p>
              </TabsContent>
            </Tabs>
          </section>

          <section aria-labelledby="mcp-grants-heading" className="space-y-4 border-t pt-8">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 id="mcp-grants-heading" className="flex items-center gap-2 text-base font-semibold">
                  <ShieldCheck className="size-4 text-primary" />
                  Conexões autorizadas neste time
                </h2>
                <p className="text-sm text-muted-foreground">
                  Revogue qualquer acesso imediatamente se não reconhecer o cliente conectado.
                </p>
              </div>
              <Button type="button" size="sm" variant="ghost" onClick={loadGrants} disabled={loading}>
                <RefreshCw className={`mr-1.5 size-4 ${loading ? "animate-spin" : ""}`} />
                Atualizar
              </Button>
            </div>

            {loading && (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            )}

            {!loading && error && (
              <div className="flex items-center justify-between rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                <span>{error}</span>
                <Button type="button" size="sm" variant="outline" onClick={loadGrants}>
                  Tentar novamente
                </Button>
              </div>
            )}

            {!loading && !error && grants.length === 0 && (
              <p className="py-2 text-sm text-muted-foreground">
                Nenhum cliente MCP conectado a este time ainda. Use a URL ao lado em Gemini, Claude ou ChatGPT para autorizar o primeiro acesso.
              </p>
            )}

            {!loading && !error && grants.length > 0 && (
              <ul className="divide-y border-y">
                {grants.map((grant) => (
                  <li
                    key={grant.id}
                    className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground">
                          {grant.clientName || grant.clientId}
                        </span>
                        <Badge variant="outline">{grant.scopes.length} escopos</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Autorizado por {grant.profileName || grant.profileEmail || "usuário"} •{" "}
                        {grant.lastUsedAt
                          ? `Último uso em ${new Date(grant.lastUsedAt).toLocaleString("pt-BR")}`
                          : "Ainda sem chamadas registradas"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={revokingId === grant.id}
                      onClick={() => handleRevoke(grant.id)}
                    >
                      <Trash2 className="mr-1.5 size-4" />
                      {revokingId === grant.id ? "Revogando..." : "Revogar acesso"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-8 lg:col-span-5 lg:border-l lg:pl-8">
          <section aria-labelledby="mcp-endpoints-heading" className="space-y-4">
            <div>
              <h2 id="mcp-endpoints-heading" className="flex items-center gap-2 text-base font-semibold">
                <Bot className="size-4 text-primary" />
                Endpoints do servidor
              </h2>
              <p className="text-sm text-muted-foreground">
                Informe a URL abaixo no cliente MCP para iniciar o fluxo OAuth 2.1.
              </p>
            </div>

            <div className="divide-y border-y">
              <div className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">Servidor MCP (Streamable HTTP)</p>
                  <code className="block truncate text-sm font-mono text-foreground">{mcpEndpoint}</code>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleCopy("endpoint", mcpEndpoint)}
                >
                  {copiedKey === "endpoint" ? <Check className="mr-1.5 size-4" /> : <Copy className="mr-1.5 size-4" />}
                  Copiar URL
                </Button>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">OAuth Protected Resource</p>
                  <code className="block truncate text-xs font-mono text-muted-foreground">{wellKnownUrl}</code>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => handleCopy("wellknown", wellKnownUrl)}
                >
                  {copiedKey === "wellknown" ? <Check className="mr-1.5 size-4" /> : <Copy className="mr-1.5 size-4" />}
                  Copiar
                </Button>
              </div>
            </div>
          </section>

          <section aria-labelledby="mcp-tools-heading" className="space-y-3">
            <div>
              <h2 id="mcp-tools-heading" className="text-base font-semibold">
                Tools disponíveis nesta versão
              </h2>
              <p className="text-xs text-muted-foreground">
                Respeitam o nível de acesso (Master, Manager ou Operador) e o time autorizado.
              </p>
            </div>

            <ul className="divide-y border-y">
              {STUDIO_TOOLS_SUMMARY.map((tool) => (
                <li key={tool.name} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <code className="text-xs font-semibold text-foreground">{tool.name}</code>
                    <p className="text-xs text-muted-foreground">{tool.desc}</p>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[11px]">
                    {tool.domain}
                  </Badge>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}
