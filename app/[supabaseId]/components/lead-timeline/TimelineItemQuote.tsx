"use client"

import { Calculator, ExternalLink } from "lucide-react"

export function quoteTimelineIcon() {
  return <Calculator className="size-4 text-primary" />
}

type PlanQuotePayload = {
  kind?: string
  action?: "created" | "linked" | "shared"
  quoteId?: string
  quoteName?: string
  uf?: string | null
  vidas?: number
  selecionados?: number
  minPrice?: number | null
  nops?: number
  shareToken?: string | null
}

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

export function TimelineItemQuote({
  body,
  payload,
}: {
  body: string | null
  payload: unknown
}) {
  const data =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as PlanQuotePayload)
      : null

  if (!data || data.kind !== "plan_quote") {
    return <p className="text-sm text-foreground">{body}</p>
  }

  const actionLabel =
    data.action === "shared"
      ? "Cotação enviada ao cliente"
      : data.action === "created"
        ? "Cotação criada"
        : "Cotação vinculada ao lead"

  const vidas = typeof data.vidas === "number" ? data.vidas : 0
  const selecionados = typeof data.selecionados === "number" ? data.selecionados : 0

  return (
    <div className="space-y-1.5 text-sm">
      <div className="font-medium text-foreground">
        {actionLabel}: <span className="text-primary">{data.quoteName || "Cotação"}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span>
          {vidas} {vidas === 1 ? "vida" : "vidas"}
          {data.uf ? ` · ${data.uf}` : ""}
        </span>
        {selecionados > 0 ? (
          <span>
            · {selecionados} {selecionados === 1 ? "plano escolhido" : "planos escolhidos"}
          </span>
        ) : null}
        {typeof data.minPrice === "number" ? (
          <span>· a partir de {formatBrl(data.minPrice)}</span>
        ) : null}
      </div>
      {data.shareToken ? (
        <a
          href={`/cotacao/${data.shareToken}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          Ver cotação do cliente
          <ExternalLink className="size-3" />
        </a>
      ) : null}
    </div>
  )
}
