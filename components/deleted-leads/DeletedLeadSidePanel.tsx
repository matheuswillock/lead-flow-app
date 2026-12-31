"use client"

import { useState, type ReactNode } from "react"
import { Separator } from "@/components/reui/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/reui/sheet"
import { getLeadStatusLabel } from "@/lib/lead-status"
import { DeletedLeadActionsMenu, DeletedLeadRowStatus, type DeletedLeadActions, type DeletedLeadActionsMenuProps } from "./DeletedLeadActionsMenu"
import { DeletedLeadCountdown } from "./DeletedLeadCountdown"
import { DeletedLeadHistory, type DeletedLeadAuditState } from "./DeletedLeadHistory"
import { DeletedLeadPersonLine } from "./DeletedLeadPerson"
import { AUDIT_SOURCE_LABELS, auditActorLabel, formatSaoPauloDateTime } from "./deletedLeadRules"
import { DELETED_LEAD_SHEET_CLOSE_CLASS } from "./deletedLeadSheetClasses"
import { formatLeadPhone } from "./deletedLeadText"
import type { DeletedLeadItem } from "./deletedLeadTypes"

export type DeletedLeadSidePanelProps = {
  item: DeletedLeadItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  audit: DeletedLeadAuditState
  onRetryAudit: () => void
  actions: DeletedLeadActions
  /** Rótulo do status. Padrão: status de estúdio. */
  statusLabel?: (status: string) => string
  /** Ao fechar, a tela decide o foco (o gatilho do lead ou o título). Ver `deletedLeadFocus.ts`. */
  onCloseAutoFocus?: (event: Event) => void
}

export function DeletedLeadSidePanel(props: DeletedLeadSidePanelProps) {
  const { item, open, onOpenChange, onCloseAutoFocus } = props
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  /** O painel ouve o Esc antes do menu: com o menu aberto, a tecla fecha só o menu. */
  const closeMenuFirst = (event: KeyboardEvent) => {
    if (!menuOpen) return
    event.preventDefault()
    setMenuOpen(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={setContent}
        side="right"
        className={`w-full overflow-y-auto sm:max-w-md ${DELETED_LEAD_SHEET_CLOSE_CLASS}`}
        onCloseAutoFocus={onCloseAutoFocus}
        onEscapeKeyDown={closeMenuFirst}
      >
        {item ? <DeletedLeadPanelBody {...props} item={item} menu={{ container: content, open: menuOpen, onOpenChange: setMenuOpen }} /> : <SheetHeader className="text-left"><SheetTitle className="sr-only">Lead excluído</SheetTitle></SheetHeader>}
      </SheetContent>
    </Sheet>
  )
}

type DeletedLeadPanelBodyProps = DeletedLeadSidePanelProps & {
  item: DeletedLeadItem
  menu: Pick<DeletedLeadActionsMenuProps, "container" | "open" | "onOpenChange">
}

function DeletedLeadPanelBody({
  item,
  audit,
  onRetryAudit,
  actions,
  statusLabel = getLeadStatusLabel,
  menu,
}: DeletedLeadPanelBodyProps) {
  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="flex items-start justify-between gap-2 pr-8">
        <SheetHeader className="min-w-0 p-0 text-left">
          <SheetTitle className="text-xl [overflow-wrap:anywhere]">{item.name}</SheetTitle>
          <SheetDescription>{item.leadCode ?? "Sem código"}</SheetDescription>
          <DeletedLeadRowStatus item={item} />
        </SheetHeader>
        <div className="-mt-8 shrink-0">
          <DeletedLeadActionsMenu item={item} actions={actions} {...menu} />
        </div>
      </div>

      <DeletedLeadDetails item={item} statusLabel={statusLabel} />

      <Separator />

      <DeletedLeadHistory audit={audit} onRetry={onRetryAudit} statusLabel={statusLabel} />
    </div>
  )
}

function DeletedLeadDetails({ item, statusLabel }: { item: DeletedLeadItem; statusLabel: (status: string) => string }) {
  const rows: Array<[string, ReactNode]> = [
    ["Telefone", item.phone ? formatLeadPhone(item.phone) : "—"],
    ["E-mail", item.email || "—"],
    ["Status", item.status ? statusLabel(item.status) : "—"],
    ["SDR", <DeletedLeadPersonLine key="sdr" name={item.sdrName} avatarUrl={item.sdrAvatarUrl} />],
    ["Closer", <DeletedLeadPersonLine key="closer" name={item.closerName} avatarUrl={item.closerAvatarUrl} />],
    ["Time", item.teamName ?? "—"],
    ["Excluído por", auditActorLabel(item.deletedByName, item.source)],
    ["Excluído em", formatSaoPauloDateTime(item.deletedAt)],
    ["Origem", item.source ? (AUDIT_SOURCE_LABELS[item.source] ?? "—") : "—"],
  ]
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">Expira em</span>
        <DeletedLeadCountdown days={item.daysUntilPurge} />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

