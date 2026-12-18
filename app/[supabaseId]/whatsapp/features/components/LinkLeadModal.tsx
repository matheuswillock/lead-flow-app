"use client"

import { useEffect, useState } from "react"
import { Combobox as ComboboxPrimitive } from "@base-ui/react"
import { ChevronsUpDownIcon, Loader2Icon, PlusIcon } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/reui/combobox"
import { cn } from "@/lib/utils"
import type { WhatsAppTeamLeadOption } from "../context/WhatsAppStudioTypes"
import { getLeadStatusBadgeMeta } from "./leadStatusBadge"

const SEARCH_DEBOUNCE_MS = 250

interface LinkLeadModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentLeadId: string | null
  searchLeads: (query?: string) => Promise<WhatsAppTeamLeadOption[]>
  onSelectLead: (leadId: string | null) => Promise<void>
  onCreateNewLead?: () => void
}

export function LinkLeadModal({
  open,
  onOpenChange,
  currentLeadId,
  searchLeads,
  onSelectLead,
  onCreateNewLead,
}: LinkLeadModalProps) {
  const [search, setSearch] = useState("")
  const [leads, setLeads] = useState<WhatsAppTeamLeadOption[]>([])
  const [selectedLead, setSelectedLead] = useState<WhatsAppTeamLeadOption | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const timer = setTimeout(() => {
      setIsSearching(true)
      void searchLeads(search)
        .then((result) => {
          if (!cancelled) setLeads(result)
        })
        .finally(() => {
          if (!cancelled) setIsSearching(false)
        })
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, search, searchLeads])

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSearch("")
      setSelectedLead(null)
    }
    onOpenChange(nextOpen)
  }

  const handleLink = async (leadId: string | null) => {
    setIsSaving(true)
    try {
      await onSelectLead(leadId)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Atrelar lead à conversa</DialogTitle>
          <DialogDescription>
            Vincule um lead do time para exibir o status na pipeline e a foto de perfil no card.
          </DialogDescription>
        </DialogHeader>

        <Combobox
          value={selectedLead}
          onValueChange={setSelectedLead}
          items={leads}
          filter={null}
          inputValue={search}
          onInputValueChange={(value, details) => {
            // Selecting an item fills the input with its name; that must not trigger a new search.
            if (details.reason === "item-press") return
            setSearch(value)
          }}
          itemToStringLabel={(lead) => lead.name}
          isItemEqualToValue={(a, b) => a.id === b.id}
        >
          <ComboboxInput
            aria-label="Buscar lead do time"
            placeholder="Buscar lead do time"
            showTrigger={false}
            showClear={true}
            className="w-full"
          >
            {!selectedLead && (
              <ComboboxPrimitive.Trigger data-slot="combobox-trigger">
                <ChevronsUpDownIcon className="pointer-events-none size-4 text-muted-foreground" />
              </ComboboxPrimitive.Trigger>
            )}
          </ComboboxInput>
          <ComboboxContent>
            {isSearching ? (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">Buscando leads...</p>
            ) : null}
            <ComboboxEmpty>Nenhum lead encontrado.</ComboboxEmpty>
            <ComboboxList>
              {(lead: WhatsAppTeamLeadOption) => {
                const statusMeta = getLeadStatusBadgeMeta(lead.status)
                return (
                  <ComboboxItem key={lead.id} value={lead} className="items-start">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 truncate text-sm font-medium">
                        {lead.name}
                        {lead.id === currentLeadId ? (
                          <Badge variant="secondary" className="h-5 text-[11px]">
                            Atual
                          </Badge>
                        ) : null}
                      </p>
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
                  </ComboboxItem>
                )
              }}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>

        <DialogFooter className="sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {onCreateNewLead ? (
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={onCreateNewLead}
                className="min-h-11"
              >
                <PlusIcon />
                Criar novo lead
              </Button>
            ) : null}
            {currentLeadId ? (
              <Button
                type="button"
                variant="ghost"
                disabled={isSaving}
                onClick={() => void handleLink(null)}
                className="min-h-11"
              >
                Remover vínculo
              </Button>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              className="min-h-11"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={!selectedLead || isSaving}
              onClick={() => {
                if (selectedLead) void handleLink(selectedLead.id)
              }}
              className="min-h-11"
            >
              {isSaving ? <Loader2Icon className="animate-spin" /> : null}
              {isSaving ? "Atrelando..." : "Atrelar"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
