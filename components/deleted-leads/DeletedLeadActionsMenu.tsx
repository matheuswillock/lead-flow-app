"use client"

import { Eye, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"
import type { DeletedLeadItem } from "./deletedLeadTypes"

export type DeletedLeadActions = {
  /** Abre o lead completo, só para leitura. */
  onViewCard: (item: DeletedLeadItem) => void
  onRestore: (item: DeletedLeadItem) => void
  /** Restaura o time excluído (página do cliente no backoffice). */
  onRestoreTeam?: (item: DeletedLeadItem) => void
  /** Sem `onPurge` não há "Excluir definitivamente" (backoffice). */
  onPurge?: (item: DeletedLeadItem) => void
  /** Pausa de exclusões ativa: a exclusão definitiva fica indisponível. */
  purgeBlocked: boolean
  /** Horário de liberação, já formatado. */
  purgeBlockedUntil: string | null
  restoringId: string | null
  restoringTeamId?: string | null
}

const ITEM_CLASS = "max-lg:min-h-11"

export type DeletedLeadActionsMenuProps = {
  item: DeletedLeadItem
  actions: DeletedLeadActions
  /** Só dentro de painel modal: o menu precisa nascer dentro dele, senão o painel toma o foco e o menu não abre. */
  container?: HTMLElement | null
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

/** Todas as ações do lead excluído, na tabela, no celular e no painel. */
export function DeletedLeadActionsMenu({ item, actions, container, open, onOpenChange }: DeletedLeadActionsMenuProps) {
  const { onViewCard, onRestore, onRestoreTeam, onPurge, purgeBlocked, purgeBlockedUntil } = actions
  const canRestoreTeam = Boolean(onRestoreTeam && item.teamDeleted && item.teamId && !item.merged)

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="max-lg:size-11" aria-label={`Mais ações para ${item.name}`}>
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56" container={container}>
        <DropdownMenuItem className={ITEM_CLASS} onSelect={() => onViewCard(item)}>
          <Eye aria-hidden="true" />
          Ver lead completo
        </DropdownMenuItem>
        {item.canRestore ? (
          <DropdownMenuItem className={ITEM_CLASS} disabled={actions.restoringId === item.id} onSelect={() => onRestore(item)}>
            <RotateCcw aria-hidden="true" />
            Restaurar
          </DropdownMenuItem>
        ) : null}
        {canRestoreTeam ? (
          <DropdownMenuItem
            className={ITEM_CLASS}
            disabled={actions.restoringTeamId === item.teamId}
            onSelect={() => onRestoreTeam?.(item)}
          >
            <RotateCcw aria-hidden="true" />
            Restaurar time
          </DropdownMenuItem>
        ) : null}
        {onPurge ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className={ITEM_CLASS} variant="destructive" disabled={purgeBlocked} onSelect={() => onPurge(item)}>
              <Trash2 aria-hidden="true" />
              Excluir definitivamente
            </DropdownMenuItem>
            {purgeBlocked ? (
              <p className="px-1.5 pt-1 pb-1 text-xs text-muted-foreground">Disponível após {purgeBlockedUntil ?? "a pausa"}.</p>
            ) : null}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Por que o lead não pode ser restaurado. As ações ficam no menu; aqui é só a situação. */
export function DeletedLeadRowStatus({ item }: { item: DeletedLeadItem }) {
  const text = item.merged ? `Mesclado em ${item.mergedIntoLeadCode ?? "outro lead"}` : item.teamDeleted ? "Time excluído" : null
  return text ? <span className="text-xs text-muted-foreground">{text}</span> : null
}
