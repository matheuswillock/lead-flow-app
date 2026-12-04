"use client"

import { useState } from "react"
import { Ban, Copy, ExternalLink, FileText, MessageCircle, Plus, Search } from "lucide-react"
import { toast } from "sonner"
import { toastUserError } from "@/lib/ui/to-user-toast-message"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useBackofficeProposals } from "../context/BackofficeProposalsHook"
import type {
  BackofficeProposalItem,
  BackofficeProposalStatusKey,
} from "../context/BackofficeProposalsTypes"
import { BackofficeProposalWizardDialog } from "../components/BackofficeProposalWizardDialog"

function formatCents(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100)
}

function formatExpiryLabel(expiresAtIso: string, status: BackofficeProposalStatusKey): string {
  if (status === "revoked") return "Revogada"
  const diffMs = new Date(expiresAtIso).getTime() - Date.now()
  if (diffMs <= 0 || status === "expired") return "Vencida"
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000))
  return `${days}d restante${days > 1 ? "s" : ""}`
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

function buildLeadWhatsAppUrl(proposal: BackofficeProposalItem): string {
  const digits = (proposal.leadPhone ?? "").replace(/\D/g, "")
  const normalized = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits
  const base = normalized.length >= 12 ? `https://wa.me/${normalized}` : "https://wa.me/"
  const msg = `Olá ${proposal.recipients.join(", ")}! Segue o link da sua proposta comercial no Corretor Studio: ${proposal.shareUrl}`
  return `${base}?text=${encodeURIComponent(msg)}`
}

export function BackofficeProposalsContainer() {
  const {
    proposals,
    leads,
    products,
    isLoading,
    canManage,
    search,
    statusFilter,
    setSearch,
    setStatusFilter,
    refresh,
    markSent,
    revokeProposal,
  } = useBackofficeProposals()
  const [wizardOpen, setWizardOpen] = useState(false)

  async function handleCopy(url: string) {
    await navigator.clipboard.writeText(url)
    toast.success("Link da proposta copiado")
  }

  async function handleSendWhatsApp(proposal: BackofficeProposalItem) {
    window.open(buildLeadWhatsAppUrl(proposal), "_blank", "noopener,noreferrer")
    try {
      await markSent(proposal.id)
    } catch {
      // Não impede abertura do WhatsApp
    }
  }

  async function handleRevoke(proposalId: string) {
    try {
      await revokeProposal(proposalId)
      toast.success("Proposta revogada")
    } catch (error) {
      toastUserError(error)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Propostas comerciais</h1>
          <p className="text-sm text-muted-foreground">
            Crie propostas personalizadas vinculadas a produtos e leads, com validade padrão de 7 dias.
          </p>
        </div>
        {canManage ? (
          <Button type="button" className="min-h-11" onClick={() => setWizardOpen(true)}>
            <Plus className="mr-1.5 size-4" />
            Nova proposta
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Gerenciador de propostas</CardTitle>
            <CardDescription>
              Acompanhe validade, produto ofertado, envio e status de cada proposta.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-3.5 left-2.5 size-4 text-muted-foreground sm:top-2.5" />
              <Input
                placeholder="Buscar lead, produto ou código..."
                className="min-h-11 pl-8 sm:min-h-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as BackofficeProposalStatusKey | "all")}
            >
              <SelectTrigger className="min-h-11 w-36 sm:min-h-9">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="active">Ativas</SelectItem>
                <SelectItem value="expired">Vencidas</SelectItem>
                <SelectItem value="revoked">Revogadas</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : proposals.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-12 text-center">
              <FileText className="size-8 text-muted-foreground" />
              <div>
                <p className="font-medium">Nenhuma proposta encontrada</p>
                <p className="text-sm text-muted-foreground">
                  Crie uma proposta comercial pelo wizard para gerar a landing page exclusiva do lead.
                </p>
              </div>
              {canManage ? (
                <Button type="button" variant="outline" className="min-h-11" onClick={() => setWizardOpen(true)}>
                  <Plus className="mr-1.5 size-4" />
                  Criar primeira proposta
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lead / Destinatários</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Prazo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {proposals.map((proposal) => (
                    <TableRow key={proposal.id}>
                      <TableCell>
                        <div className="font-medium">{proposal.leadName ?? proposal.recipients.join(", ")}</div>
                        <div className="text-xs text-muted-foreground">
                          {proposal.leadName ? proposal.recipients.join(", ") : "Sem lead vinculado"}
                        </div>
                      </TableCell>
                      <TableCell>{proposal.productName}</TableCell>
                      <TableCell className="tabular-nums font-medium">
                        {formatCents(proposal.totalCents)}
                      </TableCell>
                      <TableCell>{formatExpiryLabel(proposal.expiresAt, proposal.status)}</TableCell>
                      <TableCell>{statusBadge(proposal.status)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
                            title="Copiar link"
                            onClick={() => void handleCopy(proposal.shareUrl)}
                          >
                            <Copy className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
                            title="Enviar por WhatsApp"
                            onClick={() => void handleSendWhatsApp(proposal)}
                          >
                            <MessageCircle className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
                            title="Abrir proposta"
                            asChild
                          >
                            <a href={proposal.shareUrl} target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="size-4" />
                            </a>
                          </Button>
                          {canManage && proposal.status === "active" ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9"
                              title="Revogar proposta"
                              onClick={() => void handleRevoke(proposal.id)}
                            >
                              <Ban className="size-4 text-destructive" />
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <BackofficeProposalWizardDialog
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        leads={leads}
        products={products}
        onCreated={() => void refresh()}
      />
    </div>
  )
}
