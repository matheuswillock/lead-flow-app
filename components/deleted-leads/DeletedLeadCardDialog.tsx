"use client"

import type { ReactNode } from "react"
import { X } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/reui/dialog"
import { Skeleton } from "@/components/reui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"
import type { DeletedLeadCard } from "@/lib/leads/deleted-lead-card"
import { DeletedLeadCardActivities } from "./DeletedLeadCardActivities"
import { DeletedLeadCardData } from "./DeletedLeadCardData"
import { CardContacts, CardDocuments, CardForms, CardQuotes, CardTags } from "./DeletedLeadCardTabs"
import { leadOriginLabel } from "./deletedLeadText"
import type { DeletedLeadCardState } from "./useDeletedLeadCard"

export type DeletedLeadCardDialogProps = {
  state: DeletedLeadCardState
  onClose: () => void
  onRetry: () => void
  statusLabel: (status: string) => string
  onCloseAutoFocus?: (event: Event) => void
}

const TAB_CLASS = "flex-1 shrink-0 max-lg:h-11"
const PANEL_CLASS = "mt-0 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1"

/** Lead completo como no CRM, só para leitura. Nada aqui altera o lead: ele continua na lixeira. */
export function DeletedLeadCardDialog({ state, onClose, onRetry, statusLabel, onCloseAutoFocus }: DeletedLeadCardDialogProps) {
  const { item, card, error } = state
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        hideClose
        className="h-[90dvh] max-h-[90dvh] w-[95vw] max-w-none gap-0 p-0 lg:w-[80vw] lg:max-w-[1240px]"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="flex-row items-start justify-between gap-3 space-y-0 border-b border-border p-4 text-left sm:px-6">
          <div className="flex min-w-0 flex-col gap-2">
            <DialogTitle className="leading-tight [overflow-wrap:anywhere]">{item.name}</DialogTitle>
            <DialogDescription>
              {item.leadCode ? `ID: ${item.leadCode}. ` : ""}Lead excluído, somente leitura.
            </DialogDescription>
            <div className="flex flex-wrap gap-2">
              {item.status ? <Badge variant="outline">{statusLabel(item.status)}</Badge> : null}
              {card?.origin ? <Badge variant="secondary">{leadOriginLabel(card.origin)}</Badge> : null}
            </div>
          </div>
          <DialogClose asChild>
            <Button type="button" variant="ghost" size="icon" className="shrink-0 max-lg:size-11" aria-label="Fechar">
              <X aria-hidden="true" />
            </Button>
          </DialogClose>
        </DialogHeader>
        {card ? <CardBody card={card} /> : <CardPending error={error} onRetry={onRetry} />}
      </DialogContent>
    </Dialog>
  )
}

function CardPending({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (error) {
    return (
      <div className="flex flex-col items-start gap-3 p-4 sm:p-6">
        <p className="text-sm text-muted-foreground" role="alert">
          {error}
        </p>
        <Button type="button" variant="outline" className="max-lg:h-11" onClick={onRetry}>
          Tentar de novo
        </Button>
      </div>
    )
  }
  return (
    <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6" role="status" aria-label="Carregando lead">
      {Array.from({ length: 8 }).map((_, index) => (
        <Skeleton key={index} className="h-14 w-full" />
      ))}
    </div>
  )
}

/** Celular: uma coluna com rolagem única. Desktop: dados à esquerda e atividades à direita, como no CRM. */
function CardBody({ card }: { card: DeletedLeadCard }) {
  if (card.kind === "backoffice") {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        <DeletedLeadCardData card={card} />
      </div>
    )
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto lg:flex lg:overflow-hidden">
      <CardTabs
        className="p-4 sm:p-6 lg:flex-1"
        label="Dados do lead"
        tabs={[
          { value: "dados", label: "Dados", content: <DeletedLeadCardData card={card} /> },
          { value: "tags", label: "Tags", content: <CardTags card={card} /> },
          { value: "contatos", label: "Contatos", content: <CardContacts card={card} /> },
          { value: "documentos", label: "Documentos", content: <CardDocuments card={card} /> },
          { value: "cotacoes", label: "Cotações", content: <CardQuotes card={card} /> },
        ]}
      />
      <CardTabs
        className="border-t border-border p-4 lg:w-[360px] lg:shrink-0 lg:border-t-0 lg:border-l"
        label="Informações do lead"
        tabs={[
          { value: "atividades", label: "Atividades", content: <DeletedLeadCardActivities card={card} /> },
          { value: "formularios", label: "Formulários", content: <CardForms card={card} /> },
        ]}
      />
    </div>
  )
}

type CardTabsProps = {
  className: string
  label: string
  tabs: Array<{ value: string; label: string; content: ReactNode }>
}

function CardTabs({ className, label, tabs }: CardTabsProps) {
  return (
    <Tabs defaultValue={tabs[0].value} className={`flex min-w-0 flex-col gap-4 ${className} lg:min-h-0`}>
      <TabsList aria-label={label} className="flex h-auto w-full justify-start overflow-x-auto">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className={TAB_CLASS}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className={PANEL_CLASS}>
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  )
}
