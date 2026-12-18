"use client"

import { useState } from "react"
import { Download, FileText } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/reui/attachment"
import { Bubble, BubbleContent } from "@/components/reui/bubble"
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "@/components/reui/message"
import { cn } from "@/lib/utils"
import type { WhatsAppMessage } from "../context/WhatsAppStudioTypes"
import { WhatsAppStatusTick } from "./WhatsAppStatusTick"
import { toast } from "@/components/smoothui/toast"
import {
  WhatsAppMessageContextMenu,
  WhatsAppMessageMoreMenu,
  type WhatsAppMessageActionHandlers,
} from "./WhatsAppMessageContextMenu"
import {
  formatMessageTime,
  getInitials,
  getMessagePreview,
  isSafeMediaUrl,
} from "./whatsAppMessageRules"

interface WhatsAppMessageItemProps {
  message: WhatsAppMessage
  contactName: string
  contactAvatarUrl: string | null
  contactPhone: string
  canEdit: boolean
  showContactAvatar: boolean
  handlers: WhatsAppMessageActionHandlers
}

function Dot() {
  return <span aria-hidden="true" className="size-1 shrink-0 rounded-full bg-muted-foreground/40" />
}

function documentTypeLabel(mimeType: string | null, fileName: string | null): string {
  if (mimeType?.includes("pdf")) return "PDF"
  if (mimeType?.includes("spreadsheet") || mimeType?.includes("excel")) return "Planilha"
  if (mimeType?.includes("word")) return "Documento"
  const extension = fileName?.split(".").pop()
  return extension && extension !== fileName ? extension.toUpperCase() : "Arquivo"
}

function openDownload(url: string) {
  if (!window.open(url, "_blank", "noopener,noreferrer")) {
    toast.error("O navegador bloqueou o download. Permita a abertura de arquivos para este site.")
  }
}

function ImagePreview({ url, name }: { url: string; name: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <div role="img" aria-label={`Prévia indisponível: ${name}`} className="flex aspect-video items-center justify-center text-xs text-muted-foreground">
        Prévia indisponível
      </div>
    )
  }
  return (
    <img
      src={url}
      alt={name}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}

function renderAttachment(message: WhatsAppMessage) {
  // Sem URL http(s) não há prévia nem download: a ação some em vez de abrir um esquema arbitrário.
  if (!isSafeMediaUrl(message.mediaUrl)) return null
  const mediaUrl = message.mediaUrl
  const fileName = message.mediaFileName || `Arquivo de ${message.type}`
  const download = (
    <AttachmentActions>
      <AttachmentAction
        type="button"
        variant="secondary"
        size="icon-sm"
        aria-label={`Baixar ${fileName}`}
        title="Baixar"
        onClick={() => openDownload(mediaUrl)}
      >
        <Download aria-hidden="true" />
      </AttachmentAction>
    </AttachmentActions>
  )

  if (message.type === "image") {
    return (
      <Attachment orientation="vertical" className="w-full max-w-56">
        <AttachmentMedia variant="image">
          <ImagePreview url={mediaUrl} name={fileName} />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>{fileName}</AttachmentTitle>
        </AttachmentContent>
        {download}
      </Attachment>
    )
  }

  return (
    <Attachment className="w-full max-w-64">
      <AttachmentMedia>
        <FileText aria-hidden="true" />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{fileName}</AttachmentTitle>
        <AttachmentDescription>{documentTypeLabel(message.mediaMimeType, fileName)}</AttachmentDescription>
      </AttachmentContent>
      {download}
    </Attachment>
  )
}

function renderQuoted(message: WhatsAppMessage, contactName: string) {
  if (!message.quoted) return null
  const sender = message.quoted.senderName ?? (message.quoted.direction === "inbound" ? contactName : "Você")
  return (
    <div className="rounded-md border-s border-primary bg-muted/60 px-2 py-1 text-xs">
      <p className="truncate font-medium text-foreground">{sender}</p>
      <p className="line-clamp-2 break-words text-muted-foreground">
        {getMessagePreview({ type: message.type, content: message.quoted.content, deletedAt: null })}
      </p>
    </div>
  )
}

export function WhatsAppMessageItem({
  message,
  contactName,
  contactAvatarUrl,
  contactPhone,
  canEdit,
  showContactAvatar,
  handlers,
}: WhatsAppMessageItemProps) {
  const isOutbound = message.direction === "outbound"
  const isDeleted = Boolean(message.deletedAt)
  const senderLabel = isOutbound ? (message.sentBy?.fullName ?? null) : contactName
  const attachment = isDeleted ? null : renderAttachment(message)
  const hasBubble = isDeleted || Boolean(message.content) || Boolean(message.quoted)

  const bubble = hasBubble ? (
    <Bubble
      variant="ghost"
      align={isOutbound ? "end" : "start"}
      className={cn(
        "max-w-[85%] md:max-w-prose",
        isOutbound
          ? "border border-primary/25 bg-[color-mix(in_oklab,var(--primary)_16%,var(--card))]"
          : "border border-border/70 bg-card",
        message.status === "pending" && "opacity-70",
      )}
    >
      <BubbleContent className="space-y-1.5 text-sm leading-relaxed text-foreground">
        {renderQuoted(message, contactName)}
        {isDeleted ? (
          <p className="italic text-muted-foreground">
            {isOutbound ? "Você apagou esta mensagem" : "Esta mensagem foi apagada"}
          </p>
        ) : (
          message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>
        )}
      </BubbleContent>
    </Bubble>
  ) : null

  const tick = !isOutbound ? null : message.status === "failed" ? (
    <span className="text-destructive">Falha ao enviar</span>
  ) : message.status === "pending" ? (
    <span>Enviando…</span>
  ) : (
    <WhatsAppStatusTick status={message.status} />
  )

  return (
    <Message align={isOutbound ? "end" : "start"}>
      {!isOutbound ? (
        <MessageAvatar className={!showContactAvatar ? "invisible" : undefined} aria-hidden={!showContactAvatar}>
          {showContactAvatar ? (
            <Avatar className="size-7">
              {contactAvatarUrl ? <AvatarImage src={contactAvatarUrl} alt={contactName} /> : null}
              <AvatarFallback className="text-[11px]">{getInitials(contactName, contactPhone)}</AvatarFallback>
            </Avatar>
          ) : null}
        </MessageAvatar>
      ) : null}

      <MessageContent className={cn(isOutbound && "items-end")}>
        {senderLabel || message.timestamp || tick ? (
          <MessageHeader className="gap-1.5 text-xs text-muted-foreground">
            {senderLabel ? <span className="truncate font-medium text-foreground">{senderLabel}</span> : null}
            {senderLabel ? <Dot /> : null}
            <time dateTime={message.timestamp} className="tabular-nums">
              {formatMessageTime(message.timestamp)}
            </time>
            {tick ? (
              <>
                <Dot />
                {tick}
              </>
            ) : null}
          </MessageHeader>
        ) : null}

        <WhatsAppMessageContextMenu message={message} canEdit={canEdit} handlers={handlers}>
          <div className="flex min-w-0 max-w-full flex-col gap-1.5">
            {attachment}
            {bubble}
          </div>
        </WhatsAppMessageContextMenu>

        <MessageFooter className="gap-1.5 text-[11px] text-muted-foreground">
          {message.editedAt && !isDeleted ? (
            <>
              <span>Editada</span>
              <Dot />
            </>
          ) : null}
          <WhatsAppMessageMoreMenu message={message} canEdit={canEdit} handlers={handlers} />
        </MessageFooter>
      </MessageContent>
    </Message>
  )
}
