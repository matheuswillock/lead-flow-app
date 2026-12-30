"use client"

import { useState } from "react"
import { Download, FileSpreadsheet, FileText, ImageOff } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/reui/avatar"
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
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
import { WhatsAppAudioBubble } from "./WhatsAppAudioBubble"
import { WhatsAppImagePreviewDialog } from "./WhatsAppImagePreviewDialog"
import {
  WhatsAppMessageContextMenu,
  WhatsAppMessageMoreMenu,
  type WhatsAppMessageActionHandlers,
} from "./WhatsAppMessageContextMenu"
import {
  formatMessageTime,
  getInitials,
  getMessagePreview,
  hasVisibleMessageBubble,
  isSafeMediaUrl,
} from "./whatsAppMessageRules"

interface WhatsAppMessageItemProps {
  message: WhatsAppMessage
  contactName: string
  contactAvatarUrl: string | null
  contactPhone: string
  canEdit: boolean
  canTranscribeAudio?: boolean
  canViewTranscription?: boolean
  onTranscribeMessage?: (messageId: string, options?: { regenerate?: boolean }) => Promise<boolean>
  showContactAvatar: boolean
  handlers: WhatsAppMessageActionHandlers
}

function Dot() {
  return <span aria-hidden="true" className="size-1 shrink-0 rounded-full bg-muted-foreground/40" />
}

const SPREADSHEET_EXTENSIONS = new Set(["xls", "xlsx", "csv", "ods"])

function fileExtension(fileName: string | null): string | null {
  const extension = fileName?.split(".").pop()
  return extension && extension !== fileName ? extension.toLowerCase() : null
}

function documentTypeLabel(mimeType: string | null, fileName: string | null): string {
  if (mimeType?.includes("pdf")) return "PDF"
  if (mimeType?.includes("spreadsheet") || mimeType?.includes("excel")) return "Planilha"
  if (mimeType?.includes("word")) return "Documento"
  const extension = fileExtension(fileName)
  return extension ? extension.toUpperCase() : "Arquivo"
}

function imageTypeLabel(mimeType: string | null, fileName: string | null): string {
  const subtype = mimeType?.startsWith("image/") ? mimeType.slice("image/".length) : null
  const label = subtype || fileExtension(fileName)
  return label ? `Imagem · ${label.toUpperCase()}` : "Imagem"
}

function isSpreadsheet(mimeType: string | null, fileName: string | null): boolean {
  const extension = fileExtension(fileName)
  return Boolean(
    mimeType?.includes("spreadsheet") ||
      mimeType?.includes("excel") ||
      (extension && SPREADSHEET_EXTENSIONS.has(extension)),
  )
}

function openDownload(url: string) {
  if (!window.open(url, "_blank", "noopener,noreferrer")) {
    toast.error("O navegador bloqueou o download. Permita a abertura de arquivos para este site.")
  }
}

function DownloadAction({ name, onDownload }: { name: string; onDownload: () => void }) {
  return (
    <AttachmentActions>
      <AttachmentAction
        type="button"
        variant="secondary"
        size="icon-sm"
        aria-label={`Baixar ${name}`}
        title="Baixar"
        onClick={onDownload}
      >
        <Download aria-hidden="true" />
      </AttachmentAction>
    </AttachmentActions>
  )
}

function WhatsAppImageAttachment({ url, name, description }: { url: string; name: string; description: string }) {
  const [previewOpen, setPreviewOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const download = () => openDownload(url)

  return (
    <>
      <Attachment orientation="vertical" className="w-full max-w-56">
        <AttachmentMedia variant="image">
          {failed ? (
            <div role="img" aria-label={`Prévia indisponível: ${name}`} className="flex size-full items-center justify-center text-xs text-muted-foreground">
              <ImageOff aria-hidden="true" />
            </div>
          ) : (
            <img
              src={url}
              alt={name}
              width={448}
              height={448}
              loading="lazy"
              decoding="async"
              onError={() => setFailed(true)}
            />
          )}
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>{name}</AttachmentTitle>
          <AttachmentDescription>{description}</AttachmentDescription>
        </AttachmentContent>
        {failed ? null : (
          <AttachmentTrigger aria-label={`Ver imagem ${name}`} onClick={() => setPreviewOpen(true)} />
        )}
        <DownloadAction name={name} onDownload={download} />
      </Attachment>
      <WhatsAppImagePreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        url={url}
        name={name}
        onDownload={download}
      />
    </>
  )
}

function WhatsAppDocumentAttachment({ url, name, mimeType }: { url: string; name: string; mimeType: string | null }) {
  const Icon = isSpreadsheet(mimeType, name) ? FileSpreadsheet : FileText
  return (
    <Attachment className="w-full max-w-64">
      <AttachmentMedia>
        <Icon aria-hidden="true" />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{name}</AttachmentTitle>
        <AttachmentDescription>{documentTypeLabel(mimeType, name)}</AttachmentDescription>
      </AttachmentContent>
      <DownloadAction name={name} onDownload={() => openDownload(url)} />
    </Attachment>
  )
}

// Mídia sem URL http(s) segura (ainda não baixada ou recusada): o cartão explica em vez de sumir.
function UnavailableMedia({ type }: { type: WhatsAppMessage["type"] }) {
  const label = type === "image" ? "Imagem" : type === "audio" ? "Áudio" : "Arquivo"
  return (
    <Attachment state="error" className="w-full max-w-64">
      <AttachmentMedia>
        <ImageOff aria-hidden="true" />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{label} indisponível</AttachmentTitle>
        <AttachmentDescription>Não foi possível exibir este arquivo</AttachmentDescription>
      </AttachmentContent>
    </Attachment>
  )
}

function renderAttachment(
  message: WhatsAppMessage,
  contactName: string,
  transcriptionOptions?: {
    canTranscribeAudio: boolean
    canViewTranscription: boolean
    onTranscribeMessage?: (messageId: string, options?: { regenerate?: boolean }) => Promise<boolean>
  },
) {
  if (message.type === "text") return null
  if (!isSafeMediaUrl(message.mediaUrl)) return <UnavailableMedia type={message.type} />

  const url = message.mediaUrl
  if (message.type === "audio") {
    const isOutbound = message.direction === "outbound"
    return (
      <WhatsAppAudioBubble
        src={url}
        seed={message.id}
        tone={isOutbound ? "outbound" : "inbound"}
        label={isOutbound ? "áudio enviado" : `áudio de ${contactName}`}
        transcription={message.transcription ?? null}
        transcriptionStatus={message.transcriptionStatus ?? null}
        transcriptionError={message.transcriptionError ?? null}
        transcriptionAttempts={message.transcriptionAttempts ?? 0}
        canTranscribe={Boolean(transcriptionOptions?.canTranscribeAudio)}
        canViewTranscription={Boolean(transcriptionOptions?.canViewTranscription)}
        onTranscribe={
          transcriptionOptions?.onTranscribeMessage
            ? (options) => void transcriptionOptions.onTranscribeMessage?.(message.id, options)
            : undefined
        }
      />
    )
  }

  const name = message.mediaFileName || (message.type === "image" ? "Imagem" : "Documento")

  if (message.type === "image") {
    return (
      <WhatsAppImageAttachment
        url={url}
        name={name}
        description={imageTypeLabel(message.mediaMimeType, message.mediaFileName)}
      />
    )
  }

  return <WhatsAppDocumentAttachment url={url} name={name} mimeType={message.mediaMimeType} />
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
  canTranscribeAudio = false,
  canViewTranscription = false,
  onTranscribeMessage,
  showContactAvatar,
  handlers,
}: WhatsAppMessageItemProps) {
  const isOutbound = message.direction === "outbound"
  const isDeleted = Boolean(message.deletedAt)
  const senderLabel = isOutbound ? (message.sentBy?.fullName ?? null) : contactName
  const attachment = isDeleted
    ? null
    : renderAttachment(message, contactName, {
        canTranscribeAudio,
        canViewTranscription,
        onTranscribeMessage,
      })
  const hasBubble = isDeleted || hasVisibleMessageBubble(message)

  const bubble = hasBubble ? (
    <Bubble
      variant={isOutbound ? "tinted" : "muted"}
      align={isOutbound ? "end" : "start"}
      className={cn(
        "max-w-[85%] md:max-w-prose",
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

  const avatarUrl = isOutbound ? (message.sentBy?.profileIconUrl ?? null) : contactAvatarUrl
  const avatarAlt = isOutbound ? (message.sentBy?.fullName ?? "Você") : contactName
  const avatarFallback = isOutbound
    ? getInitials(message.sentBy?.fullName ?? "Você", "VO")
    : getInitials(contactName, contactPhone)

  return (
    <Message align={isOutbound ? "end" : "start"}>
      <MessageAvatar className={!showContactAvatar ? "invisible" : undefined} aria-hidden={!showContactAvatar}>
        {showContactAvatar ? (
          <Avatar className="size-7">
            {avatarUrl ? <AvatarImage src={avatarUrl} alt={avatarAlt} /> : null}
            <AvatarFallback className="text-[11px]">{avatarFallback}</AvatarFallback>
          </Avatar>
        ) : null}
      </MessageAvatar>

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

        <WhatsAppMessageContextMenu
          message={message}
          canEdit={canEdit}
          canTranscribe={canTranscribeAudio}
          handlers={handlers}
        >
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
          <WhatsAppMessageMoreMenu
            message={message}
            canEdit={canEdit}
            canTranscribe={canTranscribeAudio}
            handlers={handlers}
          />
        </MessageFooter>
      </MessageContent>
    </Message>
  )
}
