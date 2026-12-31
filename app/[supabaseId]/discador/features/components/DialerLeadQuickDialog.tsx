"use client"

import { useEffect, useState } from "react"
import { Calendar, Mail, Phone, User } from "lucide-react"
import { API_CLIENT_BASE } from "@/lib/route-map"
import { Badge } from "@/components/reui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Skeleton } from "@/components/reui/skeleton"

interface LeadDetailsPayload {
  readonly id: string
  readonly leadCode?: string | null
  readonly name: string
  readonly email?: string | null
  readonly phone?: string | null
  readonly status?: string | null
  readonly meetingDate?: string | null
  readonly notes?: string | null
}

interface DialerLeadQuickDialogProps {
  readonly leadId: string | null
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}

const STATUS_LABELS: Record<string, string> = {
  new_opportunity: "Nova oportunidade",
  scheduled: "Agendado",
  no_show: "No-show",
  pricingRequest: "Cotação",
  future_sale: "Venda futura",
  offerNegotiation: "Negociação",
  pending_documents: "Documentos pendentes",
  offerSubmission: "Proposta enviada",
  dps_agreement: "DPS",
  invoicePayment: "Fatura / Pagamento",
  disqualified: "Desqualificado",
  opportunityLost: "Oportunidade perdida",
  operator_denied: "Recusado pela operadora",
  contract_finalized: "Contrato finalizado",
}

export function DialerLeadQuickDialog({
  leadId,
  open,
  onOpenChange,
}: DialerLeadQuickDialogProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lead, setLead] = useState<LeadDetailsPayload | null>(null)

  useEffect(() => {
    if (!open || !leadId) return
    let active = true
    setIsLoading(true)
    setError(null)

    fetch(`${API_CLIENT_BASE}/leads/${encodeURIComponent(leadId)}/details`, {
      method: "GET",
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((json: { isValid?: boolean; errorMessages?: string[]; result?: { lead?: LeadDetailsPayload } }) => {
        if (!active) return
        if (!json?.isValid || !json.result?.lead) {
          setError(json?.errorMessages?.[0] ?? "Não foi possível carregar os dados do lead.")
          setLead(null)
          return
        }
        setLead(json.result.lead)
      })
      .catch(() => {
        if (!active) return
        setError("Erro ao consultar detalhes do lead.")
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [leadId, open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <User className="size-4 text-primary" />
            {lead ? lead.name : "Ficha do Lead"}
          </DialogTitle>
          <DialogDescription>
            Visualização rápida do lead vinculado à ligação na discadora.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex flex-col gap-3 py-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : error ? (
          <p className="py-4 text-sm text-destructive">{error}</p>
        ) : lead ? (
          <div className="flex flex-col gap-4 py-1 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              {lead.leadCode && <Badge variant="outline">{lead.leadCode}</Badge>}
              {lead.status && (
                <Badge variant={lead.status === "scheduled" ? "success-light" : "info-light"} className={lead.status !== "scheduled" ? "text-info" : ""}>
                  {STATUS_LABELS[lead.status] ?? lead.status}
                </Badge>
              )}
            </div>

            <div className="grid gap-3 rounded-xl border border-border bg-muted/30 p-3.5 text-xs">
              <div className="flex items-center gap-2">
                <Phone className="size-3.5 text-muted-foreground" />
                <span className="font-medium tabular-nums">{lead.phone ?? "Sem telefone"}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="size-3.5 text-muted-foreground" />
                <span>{lead.email ?? "Sem e-mail"}</span>
              </div>
              {lead.meetingDate && (
                <div className="flex items-center gap-2">
                  <Calendar className="size-3.5 text-muted-foreground" />
                  <span>
                    Reunião:{" "}
                    {new Date(lead.meetingDate).toLocaleString("pt-BR", {
                      timeZone: "America/Sao_Paulo",
                    })}
                  </span>
                </div>
              )}
            </div>

            {lead.notes && (
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">Observações</span>
                <p className="rounded-xl border border-border bg-card p-3 text-xs whitespace-pre-wrap">
                  {lead.notes}
                </p>
              </div>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
