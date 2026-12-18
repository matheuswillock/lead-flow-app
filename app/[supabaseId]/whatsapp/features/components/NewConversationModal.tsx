"use client"

import { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Badge } from "@/components/reui/badge"
import FloatInput from "@/components/smoothui/float-input"
import { PhoneInput } from "@/components/reui/phone-input"
import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteEmpty,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
} from "@/components/reui/autocomplete"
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
    let active = true
    const timer = setTimeout(() => {
      void searchLeads(leadSearch).then((results) => {
        if (active) setLeads(results)
      })
    }, 200)
    return () => {
      active = false
      clearTimeout(timer)
    }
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
          <TabsList variant="segment" className="w-full">
            <TabsTab value="lead" className="min-h-11 flex-1">
              Selecionar lead
            </TabsTab>
            <TabsTab value="phone" className="min-h-11 flex-1">
              Digitar número
            </TabsTab>
          </TabsList>

          <TabsPanel value="lead" className="mt-4 space-y-3">
            <label className="block text-sm font-medium" htmlFor="whatsapp-lead-search">Buscar lead por nome ou telefone</label>
            <Autocomplete
              items={leads}
              mode="none"
              value={leadSearch}
              onValueChange={(value, details) => {
                setLeadSearch(value)
                if (details.reason !== "item-press") setSelectedLeadId(null)
              }}
              itemToStringValue={(lead) => lead.name}
              autoHighlight
              openOnInputClick
            >
              <AutocompleteInput id="whatsapp-lead-search" placeholder="Digite o nome ou telefone" className="min-h-11" />
              <AutocompleteContent>
                <AutocompleteEmpty>Nenhum lead encontrado neste time.</AutocompleteEmpty>
                <AutocompleteList scrollAreaClassName="max-h-52">
                  {leads.map((lead) => {
                    const statusMeta = getLeadStatusBadgeMeta(lead.status)
                    return (
                      <AutocompleteItem
                        key={lead.id}
                        value={lead}
                        onClick={() => setSelectedLeadId(lead.id)}
                        className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{lead.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {lead.phone || "Sem telefone"}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn("shrink-0 text-[11px]", statusMeta.className)}
                        >
                          {statusMeta.label}
                        </Badge>
                      </AutocompleteItem>
                    )
                  })}
                </AutocompleteList>
              </AutocompleteContent>
            </Autocomplete>
            {selectedLeadId && <p className="text-sm text-muted-foreground">Lead selecionado: {leads.find((lead) => lead.id === selectedLeadId)?.name ?? leadSearch}</p>}
          </TabsPanel>

          <TabsPanel value="phone" className="mt-4 space-y-3">
            <label className="block text-sm font-medium" htmlFor="whatsapp-phone">Telefone com DDD</label>
            <PhoneInput id="whatsapp-phone" value={phoneInput} onChange={setPhoneInput} placeholder="(11) 99999-9999" className="min-h-11" />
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
