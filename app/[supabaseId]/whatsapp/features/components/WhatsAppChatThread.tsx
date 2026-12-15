"use client"

import { type ChangeEvent, type DragEvent, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  ExternalLink,
  FileText,
  Link2,
  Loader2,
  MessageCircle,
  Plus,
  Upload,
  UserPlus,
  Users,
} from "lucide-react"
import { AvatarFallback, AvatarImage, Avatar } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import AIConversation from "@/components/smoothui/ai-conversation"
import AIMessage from "@/components/smoothui/ai-message"
import AIPromptInput from "@/components/smoothui/ai-prompt-input"
import ButtonCopy from "@/components/smoothui/button-copy"
import ContentSkeleton from "@/components/smoothui/content-skeleton"
import SmoothButton from "@/components/smoothui/smooth-button"
import { cn } from "@/lib/utils"
import type {
  WhatsAppConversation,
  WhatsAppMessage,
} from "../context/WhatsAppStudioTypes"
import type {
  SendMessagePayload,
  UploadedWhatsAppMedia,
} from "../services/IWhatsAppStudioService"
import { getLeadStatusBadgeMeta } from "./leadStatusBadge"
import { WhatsAppStatusTick } from "./WhatsAppStatusTick"

interface WhatsAppChatThreadProps {
  supabaseId: string
  conversation: WhatsAppConversation | null
  messages: WhatsAppMessage[]
  isLoadingMessages: boolean
  isSending: boolean
  isUploadingMedia: boolean
  isConnectedAndEnabled: boolean
  onBackMobile: () => void
  onOpenLinkLead: () => void
  onOpenAssign: () => void
  onStartNewConversation: () => void
  onSendMessage: (payload: SendMessagePayload) => Promise<WhatsAppMessage | null>
  onUploadMedia: (file: File) => Promise<UploadedWhatsAppMedia | null>
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

// Tick só nas enviadas que já têm status de entrega; pending/failed ficam sem ícone.
function renderMessageTime(message: WhatsAppMessage) {
  const time = formatMessageTime(message.timestamp)
  const { status } = message
  if (message.direction !== "outbound" || status === "pending" || status === "failed") {
    return time
  }
  return (
    <span className="inline-flex items-center gap-1">
      {time}
      <WhatsAppStatusTick status={status} />
    </span>
  )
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
  isUploadingMedia,
  isConnectedAndEnabled,
  onBackMobile,
  onOpenLinkLead,
  onOpenAssign,
  onStartNewConversation,
  onSendMessage,
  onUploadMedia,
}: WhatsAppChatThreadProps) {
  const [draft, setDraft] = useState("")
  const [pendingAttachment, setPendingAttachment] = useState<UploadedWhatsAppMedia | null>(null)
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const dragDepthRef = useRef(0)

  useEffect(() => {
    setPendingAttachment(null)
    setIsDraggingFile(false)
    dragDepthRef.current = 0
  }, [conversation?.id])

  if (!conversation) {
    return (
      <Empty className="hidden md:flex">
        <EmptyHeader>
          <EmptyMedia variant="icon" className="bg-primary/10 text-primary">
            <MessageCircle />
          </EmptyMedia>
          <EmptyTitle>Selecione uma conversa</EmptyTitle>
          <EmptyDescription>
            Escolha um atendimento na coluna à esquerda ou comece uma conversa nova.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <SmoothButton type="button" onClick={onStartNewConversation} className="min-h-11 gap-2">
            <Plus className="h-4 w-4" />
            Nova conversa
          </SmoothButton>
        </EmptyContent>
      </Empty>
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

  const handleFileSelection = async (file: File | null | undefined) => {
    if (!file || !isConnectedAndEnabled || isUploadingMedia) return
    const uploaded = await onUploadMedia(file)
    if (uploaded) {
      setPendingAttachment(uploaded)
    }
  }

  const handleFileInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    await handleFileSelection(file)
  }

  const handleDragEnter = (event: DragEvent<HTMLElement>) => {
    if (!isConnectedAndEnabled) return
    if (!event.dataTransfer.types.includes("Files")) return
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current += 1
    setIsDraggingFile(true)
  }

  const handleDragOver = (event: DragEvent<HTMLElement>) => {
    if (!isConnectedAndEnabled) return
    if (!event.dataTransfer.types.includes("Files")) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = "copy"
  }

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    if (!event.dataTransfer.types.includes("Files")) return
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false)
    }
  }

  const handleDrop = async (event: DragEvent<HTMLElement>) => {
    event.preventDefault()
    event.stopPropagation()
    dragDepthRef.current = 0
    setIsDraggingFile(false)
    if (!isConnectedAndEnabled) return
    const file = event.dataTransfer.files?.[0]
    await handleFileSelection(file)
  }

  const handleSubmit = async (value: string) => {
    if (pendingAttachment) {
      const sent = await onSendMessage({
        type: pendingAttachment.type,
        mediaUrl: pendingAttachment.mediaUrl,
        content: value.trim() || undefined,
        fileName: pendingAttachment.fileName,
        mimeType: pendingAttachment.mimeType,
      })
      if (sent) {
        setDraft("")
        setPendingAttachment(null)
      }
      return
    }

    if (!value.trim()) return
    const sent = await onSendMessage({ type: "text", content: value.trim() })
    if (sent) setDraft("")
  }

  return (
    <section
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex h-full min-w-0 flex-1 flex-col bg-background"
    >
      {isDraggingFile ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-background/85 p-6 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-primary bg-card px-8 py-6 text-center shadow-lg">
            <Upload aria-hidden="true" className="h-8 w-8 text-primary" />
            <p className="font-heading text-sm font-semibold text-foreground">
              Solte o arquivo aqui para anexar
            </p>
            <p className="text-xs text-muted-foreground">
              Imagens, vídeos, áudios, PDFs ou documentos de até 16 MB
            </p>
          </div>
        </div>
      ) : null}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-3 py-3 md:px-5">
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

          <Avatar size="lg" className="shrink-0">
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
                size="compact"
                label="Copiar telefone"
                onCopy={() => navigator.clipboard.writeText(`+${conversation.contactPhone}`)}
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

      <div className="relative flex min-h-0 flex-1 flex-col">
      <div aria-hidden="true" className="whatsapp-chat-pattern pointer-events-none absolute inset-0" />
      <AIConversation
        contentKey={messages.length}
        className="relative flex-1 space-y-3 overflow-y-auto px-3 py-4 md:px-6"
      >
        {isLoadingMessages && messages.length === 0 ? (
          <div className="space-y-3">
            {[1, 2, 3].map((item) => (
              <ContentSkeleton key={item} loading className="h-14 w-2/3 rounded-xl" />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <Empty className="min-h-[220px]">
            <EmptyHeader>
              <EmptyMedia variant="icon" className="bg-primary/10 text-primary">
                <MessageCircle />
              </EmptyMedia>
              <EmptyTitle>Nenhuma mensagem ainda</EmptyTitle>
              <EmptyDescription>Envie a primeira mensagem no campo abaixo.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          messages.map((message) => {
            const isOutbound = message.direction === "outbound"
            return (
              <AIMessage
                key={message.id}
                bubble={false}
                from={isOutbound ? "user" : "assistant"}
                timestamp={renderMessageTime(message)}
                copyText={message.content ?? undefined}
                avatar={
                  !isOutbound ? (
                    <Avatar className="size-7">
                      {conversation.contactAvatarUrl ? (
                        <AvatarImage src={conversation.contactAvatarUrl} alt={title} />
                      ) : null}
                      <AvatarFallback className="text-[11px]">
                        {getInitials(title, conversation.contactPhone)}
                      </AvatarFallback>
                    </Avatar>
                  ) : undefined
                }
              >
                <div
                  className={cn(
                    "max-w-prose space-y-1.5 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed text-foreground shadow-sm",
                    isOutbound
                      ? "rounded-br-md border border-primary/25 bg-[color-mix(in_oklab,var(--primary)_16%,var(--card))]"
                      : "rounded-bl-md border border-border/70 bg-card",
                  )}
                >
                  {message.mediaUrl ? (
                    <a
                      href={message.mediaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 text-xs font-medium text-foreground underline decoration-primary decoration-2 underline-offset-4"
                    >
                      <FileText aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="truncate">
                        {message.mediaFileName || `Abrir ${message.type}`}
                      </span>
                    </a>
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
      </div>

      <div className="p-3 md:p-4">
        {!isConnectedAndEnabled ? (
          <p className="mb-2 text-xs text-amber-600 dark:text-amber-400">
            WhatsApp do time desconectado ou desativado. Conecte em Configurações para enviar
            mensagens.
          </p>
        ) : null}

        {isUploadingMedia ? (
          <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin text-primary" />
            <span>Enviando arquivo para o chat...</span>
          </div>
        ) : null}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
          className="hidden"
          onChange={handleFileInputChange}
        />

        <AIPromptInput
          aria-label="Digite uma mensagem"
          value={draft}
          onValueChange={setDraft}
          onSubmit={handleSubmit}
          attachments={
            pendingAttachment
              ? [
                  {
                    id: pendingAttachment.mediaUrl,
                    name: pendingAttachment.fileName,
                    size: pendingAttachment.size,
                  },
                ]
              : []
          }
          onRemoveAttachment={() => setPendingAttachment(null)}
          onAttach={() => fileInputRef.current?.click()}
          attachLabel="Anexar arquivo"
          disabled={!isConnectedAndEnabled || isSending || isUploadingMedia}
          placeholder="Digite uma mensagem ou arraste um arquivo..."
        />
      </div>
    </section>
  )
}
