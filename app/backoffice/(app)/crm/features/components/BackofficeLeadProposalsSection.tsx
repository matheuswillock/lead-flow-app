"use client"

import { useCallback, useEffect, useState } from "react"
import { Ban, Copy, ExternalLink, FileText, MessageCircle, Plus } from "lucide-react"
import { toast } from "sonner"
import { toastUserError } from "@/lib/ui/to-user-toast-message"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { BackofficeProposalWizardDialog } from "@/app/backoffice/(app)/propostas/features/components/BackofficeProposalWizardDialog"
import type {
  BackofficeProposalItem,
  BackofficeProposalStatusKey,
} from "@/app/backoffice/(app)/propostas/features/context/BackofficeProposalsTypes"
import { backofficeProposalsService } from "@/app/backoffice/(app)/propostas/features/services/BackofficeProposalsService"
import type { BackofficeLeadItem } from "../context/BackofficeCrmTypes"

function formatCents(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100)
}

function statusBadge(status: BackofficeProposalStatusKey) {
  switch (status) {
    case "active":
      return <Badge variant="default">Ativa</Badge>
    case "accepted":
      return <Badge variant="secondary">Aceita</Badge>
    case "expired":
      return <Badge variant="secondary">Vencida</Badge>
    case "revoked":
      return <Badge variant="destructive">Revogada</Badge>
  }
}

function formatExpiry(expiresAtIso: string, status: BackofficeProposalStatusKey): string {
  if (status === "revoked") return "Revogada"
  const diffMs = new Date(expiresAtIso).getTime() - Date.now()
  if (diffMs <= 0 || status === "expired") return "Vencida"
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000))
  return `${days}d restante${days > 1 ? "s" : ""}`
}

function buildLeadWhatsAppUrl(lead: BackofficeLeadItem, proposal: BackofficeProposalItem): string {
  const digits = (lead.phone ?? "").replace(/\D/g, "")
  const normalized = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits
  const base = normalized.length >= 12 ? `https://wa.me/${normalized}` : "https://wa.me/"
  const msg = `Olá ${proposal.recipients.join(", ")}! Segue o link da sua proposta comercial no Corretor Studio: ${proposal.shareUrl}`
  return `${base}?text=${encodeURIComponent(msg)}`
}

export function BackofficeLeadProposalsSection({
  lead,
  canManage,
}: {
  lead: BackofficeLeadItem
  canManage: boolean
}) {
  const [proposals, setProposals] = useState<BackofficeProposalItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [wizardOpen, setWizardOpen] = useState(false)

  const loadProposals = useCallback(async () => {
    setIsLoading(true)
    try {
      const items = await backofficeProposalsService.listProposals({ leadId: lead.id })
      setProposals(items)
    } catch (error) {
      console.error("[BackofficeLeadProposalsSection][loadProposals]", error)
      toastUserError(error)
    } finally {
      setIsLoading(false)
    }
  }, [lead.id])

  useEffect(() => {
    void loadProposals()
  }, [loadProposals])

  async function handleCopy(url: string) {
    await navigator.clipboard.writeText(url)
    toast.success("Link da proposta copiado")
  }

  async function handleSendWhatsApp(proposal: BackofficeProposalItem) {
    window.open(buildLeadWhatsAppUrl(lead, proposal), "_blank", "noopener,noreferrer")
    try {
      const updated = await backofficeProposalsService.markSent(proposal.id)
      setProposals((prev) => prev.map((item) => (item.id === proposal.id ? updated : item)))
    } catch {
      // Não impede abertura do WhatsApp
    }
  }

  async function handleRevoke(proposalId: string) {
    try {
      const updated = await backofficeProposalsService.revokeProposal(proposalId)
      setProposals((prev) => prev.map((item) => (item.id === proposalId ? updated : item)))
      toast.success("Proposta revogada")
    } catch (error) {
      toastUserError(error)
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <FileText className="size-4 text-muted-foreground" />
          <span>Propostas ({proposals.length})</span>
        </div>
        {canManage ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setWizardOpen(true)}
          >
            <Plus className="mr-1 size-3.5" />
            Nova proposta
          </Button>
        ) : null}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : proposals.length === 0 ? (
        <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Nenhuma proposta gerada para este lead ainda.
        </div>
      ) : (
        <div className="space-y-2">
          {proposals.map((proposal) => (
            <div
              key={proposal.id}
              className="flex flex-col gap-2 rounded-lg border p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{proposal.productName}</span>
                  {statusBadge(proposal.status)}
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatCents(proposal.totalCents)} · {formatExpiry(proposal.expiresAt, proposal.status)}
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title="Copiar link"
                  onClick={() => void handleCopy(proposal.shareUrl)}
                >
                  <Copy className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title="Enviar por WhatsApp"
                  onClick={() => void handleSendWhatsApp(proposal)}
                >
                  <MessageCircle className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon" title="Abrir proposta" asChild>
                  <a href={proposal.shareUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-4" />
                  </a>
                </Button>
                {canManage && proposal.status === "active" ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    title="Revogar proposta"
                    onClick={() => void handleRevoke(proposal.id)}
                  >
                    <Ban className="size-4 text-destructive" />
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <BackofficeProposalWizardDialog
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        initialLead={{
          id: lead.id,
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
        }}
        onCreated={() => void loadProposals()}
      />
    </section>
  )
}
