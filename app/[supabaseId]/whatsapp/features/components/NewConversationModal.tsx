"use client"

import { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import FloatInput from "@/components/smoothui/float-input"
import ScrollArea from "@/components/smoothui/scroll-area"
import SmoothButton from "@/components/smoothui/smooth-button"
import { TabsList, TabsPanel, TabsRoot, TabsTab } from "@/components/smoothui/tabs"
import { cn } from "@/lib/utils"
import type { WhatsAppTeamLeadOption } from "../context/WhatsAppStudioTypes"
import type { StartConversationPayload } from "../services/IWhatsAppStudioService"
import { getLeadStatusBadgeMeta } from "./leadStatusBadge"

interface NewConversationModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  searchLeads: (query?: string) => Promise<WhatsAppTeamLeadOption[]>
  onStartConversation: (payload: StartConversationPayload) => Promise<unknown>
}

export function NewConversationModal({
  open,
  onOpenChange,
  searchLeads,
  onStartConversation,
}: NewConversationModalProps) {
  const [activeTab, setActiveTab] = useState("lead")
  const [leadSearch, setLeadSearch] = useState("")
  const [leads, setLeads] = useState<WhatsAppTeamLeadOption[]>([])
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null)
  const [phoneInput, setPhoneInput] = useState("")
  const [initialMessage, setInitialMessage] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => {
      void searchLeads(leadSearch).then(setLeads)
    }, 200)
    return () => clearTimeout(timer)
  }, [open, leadSearch, searchLeads])

  const handleSubmit = async () => {
    setIsSubmitting(true)
    try {
      if (activeTab === "lead" && selectedLeadId) {
        await onStartConversation({
          leadId: selectedLeadId,
          initialMessage: initialMessage.trim() || undefined,
        })
      } else if (activeTab === "phone" && phoneInput.trim()) {
        await onStartConversation({
          phone: phoneInput.trim(),
          initialMessage: initialMessage.trim() || undefined,
        })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const canSubmit =
    !isSubmitting &&
    ((activeTab === "lead" && Boolean(selectedLeadId)) ||
      (activeTab === "phone" && phoneInput.replace(/\D/g, "").length >= 10))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nova conversa</DialogTitle>
          <DialogDescription>
            Inicie uma conversa simples escolhendo um lead do time ou digitando o número.
          </DialogDescription>
        </DialogHeader>

        <TabsRoot value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="w-full">
            <TabsTab value="lead" className="min-h-11 flex-1">
              Selecionar Lead
            </TabsTab>
            <TabsTab value="phone" className="min-h-11 flex-1">
              Digitar número
            </TabsTab>
          </TabsList>

          <TabsPanel value="lead" className="mt-4 space-y-3">
            <FloatInput
              label="Buscar lead por nome ou telefone"
              value={leadSearch}
              onChange={setLeadSearch}
            />
            <ScrollArea className="h-52 rounded-xl border p-2">
              {leads.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Nenhum lead encontrado neste time.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {leads.map((lead) => {
                    const statusMeta = getLeadStatusBadgeMeta(lead.status)
                    const isSelected = lead.id === selectedLeadId
                    return (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => setSelectedLeadId(lead.id)}
                        className={cn(
                          "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-muted/60",
                          isSelected && "border-primary bg-primary/5",
                        )}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{lead.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {lead.phone || "Sem telefone"}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn("shrink-0 text-[10px]", statusMeta.className)}
                        >
                          {statusMeta.label}
                        </Badge>
                      </button>
                    )
                  })}
                </div>
              )}
            </ScrollArea>
          </TabsPanel>

          <TabsPanel value="phone" className="mt-4 space-y-3">
            <FloatInput
              label="Telefone com DDD"
              value={phoneInput}
              onChange={setPhoneInput}
              placeholder="(11) 99999-9999"
            />
          </TabsPanel>
        </TabsRoot>

        <div className="mt-2 space-y-3">
          <FloatInput
            label="Mensagem inicial (opcional)"
            value={initialMessage}
            onChange={setInitialMessage}
            placeholder="Olá! Tudo bem?"
          />

          <div className="flex justify-end gap-2">
            <SmoothButton
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="min-h-11"
            >
              {isSubmitting ? "Iniciando..." : "Iniciar conversa"}
            </SmoothButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
