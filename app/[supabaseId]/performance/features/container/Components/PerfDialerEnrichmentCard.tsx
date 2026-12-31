"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useState } from "react"
import { PhoneCall } from "lucide-react"
import { useTeamContext } from "@/app/context/TeamContext"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { API_CLIENT_BASE } from "@/lib/route-map"

interface DialerOverviewSummary {
  readonly totalCalls: number
  readonly connectedCalls: number
  readonly dmcCalls: number
  readonly conversionCalls: number
  readonly connectionRatePct: number
  readonly dmcRatePct: number
}

export function PerfDialerEnrichmentCard() {
  const params = useParams<{ supabaseId: string }>()
  const { activeTeamId } = useTeamContext()
  const [summary, setSummary] = useState<DialerOverviewSummary | null>(null)

  useEffect(() => {
    if (!activeTeamId) return
    let active = true

    const now = new Date()
    const from = new Date(now)
    from.setDate(from.getDate() - 6)
    from.setHours(0, 0, 0, 0)

    const query = new URLSearchParams({
      from: from.toISOString(),
      to: now.toISOString(),
    }).toString()

    fetch(`${API_CLIENT_BASE}/discador/sgs/overview?${query}`, {
      method: "GET",
      headers: { "x-team-id": activeTeamId },
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) return null
        const body = (await res.json().catch(() => null)) as {
          isValid?: boolean
          result?: DialerOverviewSummary | null
        } | null
        return body?.isValid && body.result ? body.result : null
      })
      .then((result) => {
        if (active) setSummary(result)
      })
      .catch(() => {
        if (active) setSummary(null)
      })

    return () => {
      active = false
    }
  }, [activeTeamId])

  if (!summary) return null

  return (
    <section className="flex flex-col gap-3 border-y border-border py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <PhoneCall className="size-4 text-primary" />
            Telefonia ativa (Discadora — últimos 7 dias)
          </h2>
          <p className="text-xs text-muted-foreground">
            Indicadores complementares do time obtidos da discadora integrada.
          </p>
        </div>
        <Button variant="outline" size="sm" asChild className="min-h-10">
          <Link href={`/${params.supabaseId}/discador/desempenho`}>
            Abrir painel completo
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 divide-x divide-border sm:grid-cols-4">
        <div className="pr-4">
          <p className="text-xs text-muted-foreground">Ligações</p>
          <p className="text-xl font-semibold tabular-nums">{summary.totalCalls}</p>
        </div>
        <div className="px-4">
          <p className="text-xs text-muted-foreground">Atendidas</p>
          <p className="text-xl font-semibold tabular-nums">
            {summary.connectedCalls}{" "}
            <Badge variant="outline" className="ml-1 text-xs">
              {summary.connectionRatePct}%
            </Badge>
          </p>
        </div>
        <div className="px-4">
          <p className="text-xs text-muted-foreground">DMC</p>
          <p className="text-xl font-semibold tabular-nums">
            {summary.dmcCalls}{" "}
            <Badge variant="outline" className="ml-1 text-xs">
              {summary.dmcRatePct}%
            </Badge>
          </p>
        </div>
        <div className="pl-4">
          <p className="text-xs text-muted-foreground">Conversões</p>
          <p className="text-xl font-semibold tabular-nums">{summary.conversionCalls}</p>
        </div>
      </div>
    </section>
  )
}
