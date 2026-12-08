"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Loader2,
  Search,
  ShieldCheck,
  X,
} from "lucide-react"
import FloatInput from "@/components/smoothui/float-input"
import ScrollArea from "@/components/smoothui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { MCP_SCOPE_DESCRIPTIONS, type McpScope } from "@/lib/mcp/scopes"
import {
  fetchMcpOAuthConsentContext,
  submitMcpOAuthConsent,
} from "./features/services/mcpOAuthConsentService"

type ConsentTeam = {
  id: string
  name: string
  role: string
}

type ConsentContextResponse = {
  clientName: string
  clientId: string
  scopes: McpScope[]
  user: {
    profileId: string
    name: string | null
    email: string | null
  }
  teams: ConsentTeam[]
}

const ROLE_LABELS: Record<string, string> = {
  master: "Master",
  manager: "Manager",
  operator: "Operador",
  backoffice: "Backoffice",
}

export function OAuthConsentClient() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const clientId = searchParams.get("client_id") ?? ""
  const redirectUri = searchParams.get("redirect_uri") ?? ""
  const codeChallenge = searchParams.get("code_challenge") ?? ""
  const codeChallengeMethod = searchParams.get("code_challenge_method") ?? ""
  const state = searchParams.get("state") ?? ""
  const scope = searchParams.get("scope") ?? ""
  const resource = searchParams.get("resource") ?? ""

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [context, setContext] = useState<ConsentContextResponse | null>(null)
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([])
  const [teamSearch, setTeamSearch] = useState("")

  useEffect(() => {
    let active = true

    async function loadConsent() {
      if (!clientId || !redirectUri || !codeChallenge || codeChallengeMethod !== "S256") {
        setError("Parâmetros OAuth inválidos ou incompletos.")
        setLoading(false)
        return
      }

      try {
        const query = new URLSearchParams({
          client_id: clientId,
          redirect_uri: redirectUri,
          scope,
        })
        const res = await fetchMcpOAuthConsentContext(query)

        if (res.status === 401) {
          const currentPath = `/oauth/mcp/consent?${searchParams.toString()}`
          router.replace(`/sign-in?next=${encodeURIComponent(currentPath)}`)
          return
        }

        const data = await res.json()
        if (!res.ok) {
          if (active) setError(data.error || "Não foi possível validar a solicitação OAuth.")
          return
        }

        if (active) {
          setContext(data)
          setSelectedTeamIds([])
        }
      } catch {
        if (active) setError("Erro de conexão ao carregar autorização MCP.")
      } finally {
        if (active) setLoading(false)
      }
    }

    loadConsent()
    return () => {
      active = false
    }
  }, [clientId, redirectUri, codeChallenge, codeChallengeMethod, scope, router, searchParams])

  const filteredTeams = useMemo(() => {
    if (!context) return []
    const normalized = teamSearch.trim().toLowerCase()
    if (!normalized) return context.teams
    return context.teams.filter((team) => {
      const roleLabel = (ROLE_LABELS[team.role] ?? team.role).toLowerCase()
      return team.name.toLowerCase().includes(normalized) || roleLabel.includes(normalized)
    })
  }, [context, teamSearch])

  function toggleTeamSelection(teamId: string) {
    setSelectedTeamIds((prev) =>
      prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId]
    )
  }

  async function handleAuthorize() {
    if (selectedTeamIds.length === 0) return
    setSubmitting(true)
    setError(null)

    try {
      const res = await submitMcpOAuthConsent({
        clientId,
        teamIds: selectedTeamIds,
        redirectUri,
        codeChallenge,
        codeChallengeMethod,
        scope,
        resource: resource || undefined,
      })

      const data = await res.json()
      if (!res.ok || !data.code) {
        setError(data.error || "Falha ao emitir autorização.")
        setSubmitting(false)
        return
      }

      const target = new URL(redirectUri)
      target.searchParams.set("code", data.code)
      if (state) target.searchParams.set("state", state)
      window.location.href = target.toString()
    } catch {
      setError("Erro inesperado ao confirmar autorização.")
      setSubmitting(false)
    }
  }

  function handleDeny() {
    if (!redirectUri) {
      router.push("/")
      return
    }
    try {
      const target = new URL(redirectUri)
      target.searchParams.set("error", "access_denied")
      if (state) target.searchParams.set("state", state)
      window.location.href = target.toString()
    } catch {
      router.push("/")
    }
  }

  return (
    <main className="flex h-dvh w-full items-center justify-center overflow-hidden bg-background p-3 sm:p-6">
      <Card className="flex max-h-full w-full max-w-lg flex-col overflow-hidden border-border bg-card shadow-sm">
        <CardHeader className="shrink-0 space-y-1.5 pb-3">
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Corretor Studio MCP • OAuth 2.1
            </span>
          </div>
          <CardTitle className="text-lg font-semibold text-foreground sm:text-xl">
            {loading
              ? "Validando solicitação..."
              : context
                ? `Autorizar ${context.clientName}`
                : "Solicitação de acesso MCP"}
          </CardTitle>
          <CardDescription className="text-xs sm:text-sm">
            Escolha um ou mais times para conceder acesso ao assistente de IA. Nenhuma informação
            de times não selecionados será compartilhada.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden pt-0">
          {loading && (
            <div className="space-y-3" aria-busy="true" aria-label="Carregando autorização">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {!loading && context && context.teams.length === 0 && (
            <div className="rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
              Sua conta ({context.user.email || "sem e-mail"}) não possui nenhum time ativo no Corretor
              Studio para autorizar.
            </div>
          )}

          {!loading && context && context.teams.length > 0 && (
            <>
              <div className="flex min-h-0 flex-1 flex-col gap-2.5">
                <div className="flex shrink-0 items-center justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">
                    Selecione os times autorizados
                  </p>
                  <Badge
                    variant={selectedTeamIds.length > 0 ? "default" : "secondary"}
                    className="shrink-0 text-xs"
                  >
                    {selectedTeamIds.length === 0
                      ? "Nenhum selecionado"
                      : selectedTeamIds.length === 1
                        ? "1 selecionado"
                        : `${selectedTeamIds.length} selecionados`}
                  </Badge>
                </div>

                <div className="relative shrink-0 pt-1">
                  <FloatInput
                    label="Filtrar times por nome ou perfil"
                    placeholder="Digite o nome do time..."
                    value={teamSearch}
                    onChange={setTeamSearch}
                    icon={<Search className="size-4 text-muted-foreground" aria-hidden="true" />}
                    inputClassName="h-10 rounded-lg border-border pr-9 text-sm"
                    labelClassName="text-xs"
                  />
                  {teamSearch && (
                    <button
                      type="button"
                      onClick={() => setTeamSearch("")}
                      aria-label="Limpar filtro de times"
                      className="absolute top-1/2 right-0 mt-0.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <ScrollArea
                  scrollFade="y"
                  horizontal={false}
                  className="min-h-[140px] flex-1 rounded-lg border border-border/80 bg-muted/15"
                  viewportClassName="p-2"
                >
                  {filteredTeams.length === 0 ? (
                    <div className="flex h-24 items-center justify-center px-3 text-center text-xs text-muted-foreground">
                      Nenhum time encontrado para &ldquo;{teamSearch}&rdquo;.
                    </div>
                  ) : (
                    <div
                      className="space-y-1.5"
                      role="listbox"
                      aria-multiselectable="true"
                      aria-label="Times disponíveis"
                    >
                      {filteredTeams.map((team) => {
                        const selected = selectedTeamIds.includes(team.id)
                        return (
                          <button
                            key={team.id}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => toggleTeamSelection(team.id)}
                            className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              selected
                                ? "border-primary bg-primary/10 ring-1 ring-primary/30 shadow-xs"
                                : "border-border bg-background hover:border-primary/40 hover:bg-muted/40"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                aria-hidden="true"
                                className={`flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                  selected
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-muted-foreground/35 bg-background text-transparent"
                                }`}
                              >
                                <Check className="size-3 stroke-[2.5]" />
                              </span>
                              <Building2
                                className={`size-4 shrink-0 ${
                                  selected ? "text-primary" : "text-muted-foreground"
                                }`}
                                aria-hidden="true"
                              />
                              <span
                                className={`truncate text-sm ${
                                  selected
                                    ? "font-semibold text-foreground"
                                    : "font-medium text-foreground/90"
                                }`}
                              >
                                {team.name}
                              </span>
                            </div>
                            <Badge variant={selected ? "default" : "secondary"} className="shrink-0">
                              {ROLE_LABELS[team.role] ?? team.role}
                            </Badge>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </ScrollArea>
              </div>

              <div className="shrink-0 space-y-1.5">
                <p className="text-xs font-medium text-foreground sm:text-sm">
                  Permissões solicitadas
                </p>
                <ul className="grid grid-cols-1 gap-1.5 rounded-lg border border-border bg-muted/20 p-2.5 sm:grid-cols-2">
                  {context.scopes.map((scopeKey) => {
                    const info = MCP_SCOPE_DESCRIPTIONS[scopeKey]
                    return (
                      <li key={scopeKey} className="flex items-start gap-2 text-xs">
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="font-medium leading-tight text-foreground">
                            {info?.title ?? scopeKey}
                          </p>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </>
          )}
        </CardContent>

        <CardFooter className="shrink-0 flex-col-reverse gap-2 border-t border-border/60 pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full sm:w-auto"
            onClick={handleDeny}
            disabled={submitting}
          >
            Cancelar
          </Button>
          {!loading && context && context.teams.length > 0 && (
            <Button
              type="button"
              className="min-h-11 w-full sm:w-auto"
              onClick={handleAuthorize}
              disabled={submitting || selectedTeamIds.length === 0}
            >
              {submitting && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />}
              {selectedTeamIds.length > 1
                ? `Autorizar acesso (${selectedTeamIds.length} times)`
                : "Autorizar acesso"}
            </Button>
          )}
        </CardFooter>
      </Card>
    </main>
  )
}
