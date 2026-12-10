"use client"

import { useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  ExternalLink,
  Link2,
  Paperclip,
  UserPlus,
  Users,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import AIConversation from "@/components/smoothui/ai-conversation"
import AIMessage from "@/components/smoothui/ai-message"
import AIPromptInput from "@/components/smoothui/ai-prompt-input"
import ButtonCopy from "@/components/smoothui/button-copy"
import ContentSkeleton from "@/components/smoothui/content-skeleton"
import FloatInput from "@/components/smoothui/float-input"
import SmoothButton from "@/components/smoothui/smooth-button"
import { cn } from "@/lib/utils"
import type {
  WhatsAppConversation,
  WhatsAppMessage,
  WhatsAppMessageType,
} from "../context/WhatsAppStudioTypes"
import type { SendMessagePayload } from "../services/IWhatsAppStudioService"
import { getLeadStatusBadgeMeta } from "./leadStatusBadge"

interface WhatsAppChatThreadProps {
  supabaseId: string
  conversation: WhatsAppConversation | null
  messages: WhatsAppMessage[]
  isLoadingMessages: boolean
  isSending: boolean
  isConnectedAndEnabled: boolean
  onBackMobile: () => void
  onOpenLinkLead: () => void
  onOpenAssign: () => void
  onSendMessage: (payload: SendMessagePayload) => Promise<WhatsAppMessage | null>
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

function getInitials(name: string | null | undefined, phone: string): string {
  const source = name?.trim() || phone
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

export function WhatsAppChatThread({
  supabaseId,
  conversation,
  messages,
  isLoadingMessages,
  isSending,
  isConnectedAndEnabled,
  onBackMobile,
  onOpenLinkLead,
  onOpenAssign,
  onSendMessage,
}: WhatsAppChatThreadProps) {
  const [draft, setDraft] = useState("")
  const [showMediaPanel, setShowMediaPanel] = useState(false)
  const [mediaType, setMediaType] = useState<Exclude<WhatsAppMessageType, "text">>("image")
  const [mediaUrl, setMediaUrl] = useState("")
  const [mediaFileName, setMediaFileName] = useState("")

  if (!conversation) {
    return (
      <div className="hidden flex-1 flex-col items-center justify-center p-8 text-center md:flex">
        <p className="font-heading text-lg font-semibold text-foreground">
          Selecione uma conversa
        </p>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Escolha um atendimento na coluna à esquerda ou clique em Nova conversa para começar.
        </p>
      </div>
    )
  }

  const title =
    conversation.lead?.name || conversation.contactName || `+${conversation.contactPhone}`
  const statusMeta = conversation.lead ? getLeadStatusBadgeMeta(conversation.lead.status) : null

  const ownerSummary = [
    conversation.sdr?.fullName ? `SDR: ${conversation.sdr.fullName}` : null,
    conversation.closer?.fullName ? `Closer: ${conversation.closer.fullName}` : null,
  ]
    .filter(Boolean)
    .join(" • ")

  const handleSubmit = async (value: string) => {
    if (showMediaPanel && mediaUrl.trim()) {
      const sent = await onSendMessage({
        type: mediaType,
        mediaUrl: mediaUrl.trim(),
        content: value.trim() || undefined,
        fileName: mediaFileName.trim() || undefined,
      })
      if (sent) {
        setDraft("")
        setMediaUrl("")
        setMediaFileName("")
        setShowMediaPanel(false)
      }
      return
    }

    if (!value.trim()) return
    const sent = await onSendMessage({ type: "text", content: value.trim() })
    if (sent) setDraft("")
  }

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-background">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card/50 px-3 py-3 md:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onBackMobile}
            aria-label="Voltar para lista"
            className="min-h-11 min-w-11 md:hidden"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>

          <Avatar className="h-10 w-10 shrink-0 border">
            {conversation.contactAvatarUrl ? (
              <AvatarImage src={conversation.contactAvatarUrl} alt={title} />
            ) : null}
            <AvatarFallback className="text-xs font-semibold">
              {getInitials(title, conversation.contactPhone)}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-heading text-sm font-semibold md:text-base">{title}</h2>
              {conversation.lead && statusMeta ? (
                <Badge
                  variant="outline"
                  className={cn("h-5 px-2 text-[11px] font-medium", statusMeta.className)}
                >
                  {statusMeta.label}
                </Badge>
              ) : null}
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="tabular-nums">+{conversation.contactPhone}</span>
              <ButtonCopy
                onCopy={() => {
                  void navigator.clipboard.writeText(`+${conversation.contactPhone}`)
                }}
              />
              {ownerSummary ? <span>• {ownerSummary}</span> : <span>• Sem dono</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {conversation.lead ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                asChild
                className="min-h-11 gap-1.5"
              >
                <Link href={`/${supabaseId}/board?leadId=${conversation.lead.id}`}>
                  <ExternalLink className="h-3.5 w-3.5" />
                  Abrir lead
                </Link>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onOpenLinkLead}
                className="min-h-11 gap-1.5"
              >
                <Link2 className="h-3.5 w-3.5" />
                Trocar lead
              </Button>
            </>
          ) : (
            <SmoothButton
              type="button"
              onClick={onOpenLinkLead}
              className="min-h-11 gap-1.5"
            >
              <UserPlus className="h-4 w-4" />
              Atrelar lead
            </SmoothButton>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenAssign}
            className="min-h-11 gap-1.5"
          >
            <Users className="h-3.5 w-3.5" />
            Atribuir
          </Button>
        </div>
      </header>

      <AIConversation
        contentKey={messages.length}
        className="flex-1 space-y-3 overflow-y-auto px-3 py-4 md:px-6"
      >
        {isLoadingMessages && messages.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3].map((item) => (
              <ContentSkeleton key={item} loading className="h-14 w-2/3 rounded-xl" />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full min-h-[220px] items-center justify-center text-center text-sm text-muted-foreground">
            Nenhuma mensagem ainda. Envie a primeira mensagem abaixo.
          </div>
        ) : (
          messages.map((message) => {
            const isOutbound = message.direction === "outbound"
            return (
              <AIMessage
                key={message.id}
                from={isOutbound ? "user" : "assistant"}
                timestamp={formatMessageTime(message.timestamp)}
                copyText={message.content ?? undefined}
                avatar={
                  !isOutbound ? (
                    <Avatar className="h-7 w-7 border">
                      {conversation.contactAvatarUrl ? (
                        <AvatarImage src={conversation.contactAvatarUrl} alt={title} />
                      ) : null}
                      <AvatarFallback className="text-[10px]">
                        {getInitials(title, conversation.contactPhone)}
                      </AvatarFallback>
                    </Avatar>
                  ) : undefined
                }
              >
                <div className="space-y-1.5 text-sm">
                  {message.mediaUrl ? (
                    <div className="rounded-lg border bg-background/60 p-2 text-xs">
                      <a
                        href={message.mediaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary underline"
                      >
                        {message.mediaFileName || `Abrir ${message.type}`}
                      </a>
                    </div>
                  ) : null}
                  {message.content ? (
                    <p className="whitespace-pre-wrap break-words">{message.content}</p>
                  ) : null}
                </div>
              </AIMessage>
            )
          })
        )}
      </AIConversation>

      <div className="border-t bg-card/40 p-3 md:p-4">
        {!isConnectedAndEnabled ? (
          <p className="mb-2 text-xs text-amber-600 dark:text-amber-400">
            WhatsApp do time desconectado ou desativado. Conecte em Configurações para enviar
            mensagens.
          </p>
        ) : null}

        {showMediaPanel ? (
          <div className="mb-3 grid gap-2 rounded-xl border bg-background p-3 sm:grid-cols-3">
            <select
              aria-label="Tipo de mídia"
              value={mediaType}
              onChange={(event) =>
                setMediaType(event.target.value as Exclude<WhatsAppMessageType, "text">)
              }
              className="min-h-11 rounded-md border bg-background px-3 text-sm"
            >
              <option value="image">Imagem</option>
              <option value="audio">Áudio</option>
              <option value="video">Vídeo</option>
              <option value="document">Documento</option>
            </select>
            <FloatInput
              label="URL pública da mídia"
              value={mediaUrl}
              onChange={setMediaUrl}
              placeholder="https://..."
            />
            <FloatInput
              label="Nome do arquivo (opcional)"
              value={mediaFileName}
              onChange={setMediaFileName}
              placeholder="proposta.pdf"
            />
          </div>
        ) : null}

        <AIPromptInput
          aria-label="Digite uma mensagem"
          value={draft}
          onValueChange={setDraft}
          onSubmit={handleSubmit}
          onAttach={() => setShowMediaPanel((prev) => !prev)}
          disabled={!isConnectedAndEnabled || isSending}
          placeholder="Digite uma mensagem simples..."
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowMediaPanel((prev) => !prev)}
            className="min-h-11 gap-1.5 text-xs text-muted-foreground"
          >
            <Paperclip className="h-3.5 w-3.5" />
            {showMediaPanel ? "Ocultar anexo" : "Anexar mídia"}
          </Button>
        </AIPromptInput>
      </div>
    </section>
  )
}
