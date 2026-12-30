"use client"

import type { ReactNode } from "react"
import { Copy, FileText, Info, MoreHorizontal, Pencil, Reply, RotateCcw, Trash2 } from "lucide-react"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/reui/context-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"
import { Button } from "@/components/reui/button"
import type { WhatsAppMessage } from "../context/WhatsAppStudioTypes"
import { cn } from "@/lib/utils"
import { EDIT_WINDOW_HINT } from "./whatsAppMessageRules"

export type WhatsAppMessageActionKey = "details" | "reply" | "copy" | "transcribe" | "edit" | "delete"

export interface WhatsAppMessageActionHandlers {
  onDetails: () => void
  onReply: () => void
  onCopy: () => void
  onTranscribe?: () => void
  onEdit: () => void
  onDelete: () => void
}

interface MessageAction {
  key: WhatsAppMessageActionKey
  label: string
  icon: typeof Copy
  disabled?: boolean
  hint?: string
  destructive?: boolean
  separatorBefore?: boolean
}

function buildAudioTranscribeAction(
  message: WhatsAppMessage,
  canTranscribe: boolean,
): MessageAction | null {
  if (!canTranscribe || message.type !== "audio" || message.deletedAt) return null
  if (message.transcriptionStatus === "pending" || message.transcriptionStatus === "processing") {
    return null
  }
  const isCompleted = message.transcriptionStatus === "completed"
  const attempts =
    message.transcriptionAttempts && message.transcriptionAttempts > 0
      ? message.transcriptionAttempts
      : isCompleted
        ? 1
        : 0
  const reachedLimit = attempts >= 3
  return {
    key: "transcribe",
    label: isCompleted ? "Regenerar transcrição" : "Transcrever",
    icon: isCompleted ? RotateCcw : FileText,
    disabled: reachedLimit,
    hint: reachedLimit ? "Limite de 3 transcrições atingido" : undefined,
  }
}

// Regras do menu: recebida só responde e copia; apagada só mostra os dados.
export function getMessageActions(
  message: WhatsAppMessage,
  canEdit: boolean,
  canTranscribe = false,
): MessageAction[] {
  if (message.deletedAt) {
    return [{ key: "details", label: "Dados da mensagem", icon: Info }]
  }
  const transcribeAction = buildAudioTranscribeAction(message, canTranscribe)
  if (message.direction !== "outbound") {
    const inboundActions: MessageAction[] = [
      { key: "reply", label: "Responder", icon: Reply },
      { key: "copy", label: "Copiar", icon: Copy },
    ]
    if (transcribeAction) inboundActions.push(transcribeAction)
    return inboundActions
  }
  const actions: MessageAction[] = [
    { key: "details", label: "Dados da mensagem", icon: Info },
    { key: "reply", label: "Responder", icon: Reply },
    { key: "copy", label: "Copiar", icon: Copy },
  ]
  if (transcribeAction) actions.push(transcribeAction)
  if (message.type === "text") {
    actions.push({
      key: "edit",
      label: "Editar",
      icon: Pencil,
      disabled: !canEdit,
      hint: canEdit ? undefined : EDIT_WINDOW_HINT,
      separatorBefore: true,
    })
  }
  actions.push({ key: "delete", label: "Apagar", icon: Trash2, destructive: true, separatorBefore: message.type !== "text" })
  return actions
}

function useActionDispatch(handlers: WhatsAppMessageActionHandlers) {
  return (key: WhatsAppMessageActionKey) => {
    const map: Record<WhatsAppMessageActionKey, () => void> = {
      details: handlers.onDetails,
      reply: handlers.onReply,
      copy: handlers.onCopy,
      transcribe: () => handlers.onTranscribe?.(),
      edit: handlers.onEdit,
      delete: handlers.onDelete,
    }
    map[key]()
  }
}

interface WhatsAppMessageContextMenuProps {
  message: WhatsAppMessage
  canEdit: boolean
  canTranscribe?: boolean
  handlers: WhatsAppMessageActionHandlers
  children: ReactNode
}

// Clique direito na bolha. Toque usa o botão "Mais" (WhatsAppMessageMoreMenu).
export function WhatsAppMessageContextMenu({
  message,
  canEdit,
  canTranscribe = false,
  handlers,
  children,
}: WhatsAppMessageContextMenuProps) {
  const dispatch = useActionDispatch(handlers)
  const actions = getMessageActions(message, canEdit, canTranscribe)
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        {actions.map((action) => (
          <div key={action.key}>
            {action.separatorBefore ? <ContextMenuSeparator /> : null}
            <ContextMenuItem
              disabled={action.disabled}
              onSelect={() => dispatch(action.key)}
              className={cn(
                "items-start gap-2 [&_svg]:size-4 [&_svg]:shrink-0",
                action.destructive && "text-destructive focus:text-destructive",
              )}
            >
              <action.icon aria-hidden="true" className="mt-0.5" />
              <span className="flex flex-col">
                {action.label}
                {action.hint ? (
                  <span className="text-xs text-muted-foreground">{action.hint}</span>
                ) : null}
              </span>
            </ContextMenuItem>
          </div>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  )
}

interface WhatsAppMessageMoreMenuProps {
  message: WhatsAppMessage
  canEdit: boolean
  canTranscribe?: boolean
  handlers: WhatsAppMessageActionHandlers
}

// Alternativa ao clique direito: botão visível no foco e no toque.
export function WhatsAppMessageMoreMenu({
  message,
  canEdit,
  canTranscribe = false,
  handlers,
}: WhatsAppMessageMoreMenuProps) {
  const dispatch = useActionDispatch(handlers)
  const actions = getMessageActions(message, canEdit, canTranscribe)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Mais ações da mensagem"
          className="min-h-11 min-w-11 opacity-100 md:size-7 md:min-h-0 md:min-w-0 md:opacity-0 md:group-hover/message:opacity-100 md:focus-visible:opacity-100"
        >
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {actions.map((action) => (
          <div key={action.key}>
            {action.separatorBefore ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem
              disabled={action.disabled}
              onSelect={() => dispatch(action.key)}
              className={cn(
                "items-start gap-2 [&_svg]:size-4 [&_svg]:shrink-0",
                action.destructive && "text-destructive focus:text-destructive",
              )}
            >
              <action.icon aria-hidden="true" className="mt-0.5" />
              <span className="flex flex-col">
                {action.label}
                {action.hint ? (
                  <span className="text-xs text-muted-foreground">{action.hint}</span>
                ) : null}
              </span>
            </DropdownMenuItem>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
