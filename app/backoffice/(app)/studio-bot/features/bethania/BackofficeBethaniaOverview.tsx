"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Activity, AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, CircleOff, Clock3, Copy, KeyRound, Link2, MessageSquare, Radio, ScrollText, Server, ServerCog, ShieldCheck, Webhook, XCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { useBackofficeBethania } from "./BackofficeBethaniaContext"

const HEALTH_LABELS = { healthy: "Endpoint acessível", unhealthy: "Endpoint indisponível", unconfigured: "Endpoint não configurado" } as const
const LOG_LABELS: Record<string, string> = { pending: "Pendente", sending: "Enviando", sent: "Entregue", failed: "Falhou", suppressed: "Suprimido" }
const STUDIO_BOT_LINKS = [
  { href: "/backoffice/studio-bot/canal", label: "Gerenciar canal", icon: Radio },
  { href: "/backoffice/studio-bot/vinculacoes", label: "Ver vinculações", icon: Link2 },
  { href: "/backoffice/studio-bot/conversas", label: "Abrir inbox", icon: MessageSquare },
  { href: "/backoffice/studio-bot/verificacoes", label: "Auditoria de verificações", icon: ShieldCheck },
  { href: "/backoffice/studio-bot/ops", label: "Ops / Host", icon: ServerCog },
  { href: "/backoffice/studio-bot/ia", label: "IA", icon: ScrollText },
] as const

export function BackofficeBethaniaOverview() {
  const { overview, events, logs, selectedEventType, logsPage, logsPageSize, logsTotal, isLoading, isSaving, isVerifying, error, generatedSenderSecret, setSelectedEventType, setLogsPage, togglePause, setSenderUrl, generateSenderSecret, verifySenderHealth } = useBackofficeBethania()
  const [webhookUrl, setWebhookUrl] = useState("")
  const [copiedSecret, setCopiedSecret] = useState(false)
  const [isRotationDialogOpen, setIsRotationDialogOpen] = useState(false)
  useEffect(() => setWebhookUrl(overview?.sender.webhookUrl ?? ""), [overview?.sender.webhookUrl])
  const selectedEvent = events.find((event) => event.eventType === selectedEventType)
  const lastPage = Math.max(1, Math.ceil(logsTotal / logsPageSize))

  function handleGenerateSenderSecret() {
    const rotating = Boolean(overview?.sender.hasSigningSecret)
    if (rotating) {
      setIsRotationDialogOpen(true)
      return
    }
    setCopiedSecret(false)
    void generateSenderSecret(false).catch(() => undefined)
  }

  if (isLoading) return <main className="flex min-h-0 w-full flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8"><Skeleton className="h-10 w-64" /><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" /></main>

  return (
    <main className="flex w-full flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8" aria-label="Operação da Bethânia">
      <header className="flex flex-col gap-1 border-b border-border/60 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">Bethânia · automações</h1>
        <p className="text-sm text-muted-foreground">Status do bot, controles de entrega e auditoria dos eventos da agenda.</p>
      </header>
      {error ? <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</p> : null}

      <section className="grid gap-8 lg:grid-cols-2" aria-label="Estado do sistema">
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold">Estado da Bethânia</h2>
              <p className="text-sm text-muted-foreground">Controle global da fila de mensagens automáticas.</p>
            </div>
            <Badge variant={overview?.paused ? "destructive" : "outline"}>{overview?.paused ? "Pausada" : "Ativa"}</Badge>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-muted text-foreground"><Activity aria-hidden="true" /></span>
              <div>
                <p className="font-medium">{overview?.paused ? "Bethânia está pausada" : "Bethânia está ativa"}</p>
                <p className="text-sm text-muted-foreground">A pausa global interrompe todos os eventos de saída.</p>
              </div>
            </div>
            <label className="flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-sm font-medium">
              Pausa de emergência
              <Switch aria-label="Pausa de emergência" checked={overview?.paused ?? false} disabled={isSaving} onCheckedChange={(paused) => void togglePause({ scope: "global", paused })} />
            </label>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 className="flex items-center gap-2 text-base font-semibold"><Server aria-hidden="true" className="size-4" /> Saúde do conector</h2>
              <p className="text-sm text-muted-foreground">Teste de disponibilidade: valida HTTPS e `/healthz`; não testa HMAC nem envio de mensagem.</p>
            </div>
            <Badge
              variant="outline"
              className={
                overview?.sender.health === "healthy"
                  ? "w-fit gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : overview?.sender.health === "unhealthy"
                    ? "w-fit gap-1.5 border-destructive/40 bg-destructive/10 text-destructive"
                    : "w-fit gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
              }
            >
              {overview?.sender.health === "healthy" ? (
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
              ) : overview?.sender.health === "unhealthy" ? (
                <XCircle className="size-3.5" aria-hidden="true" />
              ) : (
                <AlertCircle className="size-3.5" aria-hidden="true" />
              )}
              <span>{overview ? HEALTH_LABELS[overview.sender.health] : "Indisponível"}</span>
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">{overview?.sender.configured ? "Envio configurado" : "Configuração de envio ausente"}</p>
          <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void setSenderUrl(webhookUrl).catch(() => undefined) }}>
            <label htmlFor="bethania-webhook-url" className="text-sm font-medium">URL do webhook</label>
            <input id="bethania-webhook-url" aria-label="URL do webhook" type="url" inputMode="url" autoComplete="url" value={webhookUrl} onChange={(event) => setWebhookUrl(event.target.value)} placeholder="https://sender.example.com" className="min-h-11 w-full rounded-md border bg-background px-3 py-2 font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <p className="text-xs text-muted-foreground">Informe apenas a origem do conector (HTTPS e domínio permitido). Segredos não são aceitos nem exibidos.</p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className="min-h-11 w-fit" disabled={isSaving || !webhookUrl.trim()}>Salvar URL</Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-fit"
                disabled={isSaving || isVerifying || !overview?.sender.configured}
                onClick={() => void verifySenderHealth()}
              >
                {isVerifying ? "Testando HTTPS + /healthz..." : "Testar HTTPS + /healthz"}
              </Button>
            </div>
          </form>

          <Separator />

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <KeyRound aria-hidden="true" className="size-4" />
                Chave de assinatura (HMAC)
              </span>
              <Badge variant={overview?.sender.hasSigningSecret ? "outline" : "secondary"}>
                {overview?.sender.hasSigningSecret ? "Chave HMAC configurada" : "Chave HMAC não gerada"}
              </Badge>
            </div>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-fit"
              disabled={isSaving}
              onClick={handleGenerateSenderSecret}
              >
              {overview?.sender.hasSigningSecret ? "Regenerar chave HMAC" : "Gerar chave HMAC"}
            </Button>
            {generatedSenderSecret ? (
              <div className="flex flex-col gap-2 rounded-md border bg-muted/40 p-3">
                <p className="text-xs text-muted-foreground">
                  Copie e configure esta chave no servidor Hermes (<code>BETHANIA_WEBHOOK_SECRET</code>). Ela não será exibida novamente após recarregar a página. Ao regenerar, a chave anterior é invalidada imediatamente; só retome os envios após atualizar o segredo no Hermes.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="break-all rounded bg-background px-2 py-1 text-xs">{generatedSenderSecret}</code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    onClick={() => {
                      void navigator.clipboard?.writeText(generatedSenderSecret)
                      setCopiedSecret(true)
                    }}
                  >
                    <Copy className="size-4" data-icon="inline-start" />
                    {copiedSecret ? "Copiada" : "Copiar chave"}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <Separator />

      <section className="flex flex-col gap-4" aria-labelledby="events-heading">
        <div className="flex flex-col gap-1">
          <h2 id="events-heading" className="text-lg font-semibold">Eventos monitorados</h2>
          <p className="text-sm text-muted-foreground">Pausas individuais não alteram o estado global.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((event) => (
            <div key={event.eventType} className="flex min-h-20 items-center justify-between gap-4 border-b border-border/60 pb-4">
              <div className="flex min-w-0 flex-col gap-1">
                <p className="font-medium">{event.description}</p>
                <code className="break-all text-xs text-muted-foreground">{event.eventType}</code>
              </div>
              <label className="flex min-h-11 shrink-0 items-center gap-2 text-sm">
                <span>{event.paused ? "Pausado" : "Ativo"}</span>
                <Switch aria-label={`${event.paused ? "Retomar" : "Pausar"} ${event.description.toLowerCase()}`} checked={event.paused} disabled={isSaving} onCheckedChange={(paused) => void togglePause({ scope: "event", eventType: event.eventType, paused })} />
              </label>
            </div>
          ))}
        </div>
      </section>

      <Separator />

      <section className="flex flex-col gap-4" aria-labelledby="logs-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-1">
            <h2 id="logs-heading" className="flex items-center gap-2 text-base font-semibold"><Webhook aria-hidden="true" className="size-4" /> Registros de entrega</h2>
            <p className="text-sm text-muted-foreground">Últimas tentativas para o evento selecionado.</p>
          </div>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Filtrar por evento
            <select className="min-h-11 rounded-md border bg-background px-3 text-sm" value={selectedEventType} onChange={(event) => setSelectedEventType(event.target.value)} aria-label="Filtrar registros por evento">
              {events.map((item) => <option key={item.eventType} value={item.eventType}>{item.description}</option>)}
            </select>
          </label>
        </div>

        <div className="flex flex-col gap-2">
          {logs.length ? logs.map((log) => (
            <div key={log.id} className="flex flex-col gap-2 border-b border-border/60 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={log.status === "failed" ? "destructive" : "secondary"}>{LOG_LABELS[log.status] ?? log.status}</Badge>
                  <span className="text-xs text-muted-foreground">{log.attempts} {log.attempts === 1 ? "tentativa" : "tentativas"}</span>
                </div>
                <code className="break-all text-xs text-muted-foreground">{log.errorCode ? `Código: ${log.errorCode}` : "Sem código de erro"}</code>
              </div>
              <time className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground" dateTime={log.createdAt}>
                <Clock3 aria-hidden="true" className="size-4" />
                {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(log.createdAt))}
              </time>
            </div>
          )) : (
            <div className="flex items-center gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              <CircleOff aria-hidden="true" className="size-4" />
              Nenhum registro para este evento.
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{logsTotal} registros · página {logsPage} de {lastPage}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="min-h-11" aria-label="Página anterior" disabled={logsPage <= 1} onClick={() => setLogsPage(logsPage - 1)}><ChevronLeft data-icon="inline-start" />Anterior</Button>
            <Button type="button" variant="outline" className="min-h-11" aria-label="Próxima página" disabled={logsPage >= lastPage} onClick={() => setLogsPage(logsPage + 1)}>Próxima página<ChevronRight data-icon="inline-end" /></Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{selectedEvent ? `Evento: ${selectedEvent.description}` : "Selecione um evento para consultar os registros."}</p>
      </section>

      <Separator />

      <section className="flex flex-col gap-3" aria-labelledby="studio-bot-links-heading">
        <div className="flex flex-col gap-1">
          <h2 id="studio-bot-links-heading" className="text-base font-semibold">Telas do Studio Bot</h2>
          <p className="text-sm text-muted-foreground">Acesso direto às páginas operacionais complementares.</p>
        </div>
        <nav aria-label="Navegação do Studio Bot" className="flex flex-wrap gap-2">
          {STUDIO_BOT_LINKS.map(({ href, label, icon: Icon }) => (
            <Button key={href} variant="outline" size="sm" className="min-h-11" asChild>
              <Link href={href}>
                <Icon className="size-4" data-icon="inline-start" />
                {label}
              </Link>
            </Button>
          ))}
        </nav>
      </section>

      <AlertDialog open={isRotationDialogOpen} onOpenChange={setIsRotationDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Invalidar a chave HMAC atual?</AlertDialogTitle>
            <AlertDialogDescription>
              A chave atual será invalidada imediatamente. Confirme apenas se você pode atualizar o segredo no servidor Hermes antes de retomar os envios.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              setCopiedSecret(false)
              void generateSenderSecret(true).catch(() => undefined)
            }}>
              Invalidar e gerar nova chave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <p className="sr-only" aria-live="polite">{isSaving ? "Salvando pausa" : ""}</p>
    </main>
  )
}
