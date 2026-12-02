"use client"

import { useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { CheckCircle2, ShieldCheck, AlertCircle, Building2, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { MCP_SCOPE_DESCRIPTIONS, type McpScope } from "@/lib/mcp/scopes"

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
  const [selectedTeamId, setSelectedTeamId] = useState<string>("")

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
        const res = await fetch(`/api/oauth/mcp/consent?${query.toString()}`, {
          cache: "no-store",
        })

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
          if (Array.isArray(data.teams) && data.teams.length > 0) {
            setSelectedTeamId(data.teams[0].id)
          }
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

  async function handleAuthorize() {
    if (!selectedTeamId) return
    setSubmitting(true)
    setError(null)

    try {
      const res = await fetch("/api/oauth/mcp/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          teamId: selectedTeamId,
          redirectUri,
          codeChallenge,
          codeChallengeMethod,
          scope,
          resource: resource || undefined,
        }),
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
    <main className="flex min-h-screen w-full items-center justify-center bg-background px-4 py-10">
      <Card className="w-full max-w-lg border-border bg-card shadow-sm">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="size-5" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Corretor Studio MCP • OAuth 2.1
            </span>
          </div>
          <CardTitle className="text-xl font-semibold text-foreground">
            {loading
              ? "Validando solicitação..."
              : context
                ? `Autorizar ${context.clientName}`
                : "Solicitação de acesso MCP"}
          </CardTitle>
          <CardDescription>
            Escolha exatamente um time para conceder acesso ao assistente de IA. Nenhuma informação de
            outros times será compartilhada.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {loading && (
            <div className="space-y-3" aria-busy="true" aria-label="Carregando autorização">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-16 w-full" />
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
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Selecione o time autorizado</p>
                <div className="space-y-2" role="radiogroup" aria-label="Times disponíveis">
                  {context.teams.map((team) => {
                    const selected = selectedTeamId === team.id
                    return (
                      <button
                        key={team.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setSelectedTeamId(team.id)}
                        className={`flex w-full items-center justify-between rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          selected
                            ? "border-primary bg-primary/5"
                            : "border-border bg-background hover:bg-muted/40"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Building2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          <span className="truncate text-sm font-medium text-foreground">{team.name}</span>
                        </div>
                        <Badge variant={selected ? "default" : "secondary"} className="shrink-0">
                          {ROLE_LABELS[team.role] ?? team.role}
                        </Badge>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Permissões solicitadas</p>
                <ul className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                  {context.scopes.map((scopeKey) => {
                    const info = MCP_SCOPE_DESCRIPTIONS[scopeKey]
                    return (
                      <li key={scopeKey} className="flex items-start gap-2.5 text-sm">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                        <div>
                          <p className="font-medium text-foreground">{info?.title ?? scopeKey}</p>
                          {info?.description && (
                            <p className="text-xs text-muted-foreground">{info.description}</p>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </>
          )}
        </CardContent>

        <CardFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="min-h-11" onClick={handleDeny} disabled={submitting}>
            Cancelar
          </Button>
          {!loading && context && context.teams.length > 0 && (
            <Button
              type="button"
              className="min-h-11"
              onClick={handleAuthorize}
              disabled={submitting || !selectedTeamId}
            >
              {submitting && <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />}
              Autorizar acesso
            </Button>
          )}
        </CardFooter>
      </Card>
    </main>
  )
}
