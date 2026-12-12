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
import { Button } from "@/components/ui/button"
import FloatInput from "@/components/smoothui/float-input"
import ScrollArea from "@/components/smoothui/scroll-area"
import SmoothButton from "@/components/smoothui/smooth-button"
import { cn } from "@/lib/utils"
import type { WhatsAppTeamLeadOption } from "../context/WhatsAppStudioTypes"
import { getLeadStatusBadgeMeta } from "./leadStatusBadge"

interface LinkLeadModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentLeadId: string | null
  searchLeads: (query?: string) => Promise<WhatsAppTeamLeadOption[]>
  onSelectLead: (leadId: string | null) => Promise<void>
}

export function LinkLeadModal({
  open,
  onOpenChange,
  currentLeadId,
  searchLeads,
  onSelectLead,
}: LinkLeadModalProps) {
  const [search, setSearch] = useState("")
  const [leads, setLeads] = useState<WhatsAppTeamLeadOption[]>([])
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => {
      void searchLeads(search).then(setLeads)
    }, 200)
    return () => clearTimeout(timer)
  }, [open, search, searchLeads])

  const handlePick = async (leadId: string | null) => {
    setIsSaving(true)
    try {
      await onSelectLead(leadId)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Atrelar lead à conversa</DialogTitle>
          <DialogDescription>
            Vincule um lead do time para exibir o status na pipeline e a foto de perfil no card.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <FloatInput label="Buscar lead do time" value={search} onChange={setSearch} />

          <ScrollArea className="h-64 rounded-xl border p-2">
            {leads.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted-foreground">
                Nenhum lead encontrado.
              </p>
            ) : (
              <div className="space-y-1.5">
                {leads.map((lead) => {
                  const statusMeta = getLeadStatusBadgeMeta(lead.status)
                  const isCurrent = lead.id === currentLeadId
                  return (
                    <div
                      key={lead.id}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-lg border px-3 py-2",
                        isCurrent && "border-primary bg-primary/5",
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{lead.name}</p>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">
                            {lead.phone || "Sem telefone"}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn("h-5 text-[11px]", statusMeta.className)}
                          >
                            {statusMeta.label}
                          </Badge>
                        </div>
                      </div>

                      <SmoothButton
                        type="button"
                        disabled={isSaving || isCurrent}
                        onClick={() => void handlePick(lead.id)}
                        className="min-h-11 shrink-0"
                      >
                        {isCurrent ? "Atual" : "Atrelar"}
                      </SmoothButton>
                    </div>
                  )
                })}
              </div>
            )}
          </ScrollArea>

          {currentLeadId ? (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => void handlePick(null)}
                className="min-h-11"
              >
                Remover vínculo do lead
              </Button>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
