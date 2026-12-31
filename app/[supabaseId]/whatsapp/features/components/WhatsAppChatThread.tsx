"use client"

import { type ChangeEvent, type DragEvent, useEffect, useRef, useState } from "react"
import { Loader2, MessageCircle, Plus, Upload } from "lucide-react"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import AIConversation from "@/components/smoothui/ai-conversation"
import AIPromptInput from "@/components/smoothui/ai-prompt-input"
import { WhatsAppAudioBubble } from "./WhatsAppAudioBubble"
import { WhatsAppVoiceComposerBar } from "./WhatsAppVoiceComposerBar"
import { WhatsAppVoiceRecorderButton } from "./WhatsAppVoiceRecorderButton"
import { useAudioInputDevices } from "../hooks/useAudioInputDevices"
import { useVoiceRecorder } from "../hooks/useVoiceRecorder"
import ContentSkeleton from "@/components/smoothui/content-skeleton"
import SmoothButton from "@/components/smoothui/smooth-button"
import { toast } from "@/components/smoothui/toast"
import { getLeadStatusBadgeMeta } from "./leadStatusBadge"
import type {
  WhatsAppConversation,
  WhatsAppContactProfile,
  WhatsAppMessage,
  WhatsAppTeamTag,
} from "../context/WhatsAppStudioTypes"
import type {
  AssignConversationPayload,
  SendMessagePayload,
  MediaUploadOrigin,
  UploadedWhatsAppMedia,
} from "../services/IWhatsAppStudioService"
import { WhatsAppMessageItem } from "./WhatsAppMessageItem"
import type { WhatsAppMessageActionHandlers } from "./WhatsAppMessageContextMenu"
import { DeleteMessageDialog, EditMessageDialog, MessageDetailsDialog } from "./WhatsAppMessageDialogs"
import { WhatsAppReplyBar } from "./WhatsAppReplyBar"
import { WhatsAppChatThreadHeader } from "./WhatsAppChatThreadHeader"
import {
  canEditMessage,
  formatMessageDayLabel,
  getMessageDayKey,
} from "./whatsAppMessageRules"

interface WhatsAppChatThreadProps {
  conversation: WhatsAppConversation | null
  messages: WhatsAppMessage[]
  isLoadingMessages: boolean
  isSending: boolean
  isUploadingMedia: boolean
  isConnectedAndEnabled: boolean
  onBackMobile: () => void
  onOpenLead: (leadId: string) => void
  onOpenLinkLead: () => void
  onUnlinkLead: (leadId: string) => Promise<void>
  onAssignConversation: (payload: AssignConversationPayload) => Promise<void>
  onStartNewConversation: () => void
  onSendMessage: (payload: SendMessagePayload) => Promise<WhatsAppMessage | null>
  onUploadMedia: (file: File, origin?: MediaUploadOrigin) => Promise<UploadedWhatsAppMedia | null>
  onLoadContactProfile: (conversationId: string) => Promise<WhatsAppContactProfile>
  /** Flag do backoffice: mostra o botão de gravar áudio no composer. */
  canRecordAudio: boolean
  canTranscribeAudio: boolean
  canViewTranscription: boolean
  initialDraft?: string | null
  onConsumeInitialDraft?: () => void
  onEditMessage: (messageId: string, content: string) => Promise<boolean>
  onDeleteMessage: (messageId: string) => Promise<boolean>
  onTranscribeMessage: (messageId: string, options?: { regenerate?: boolean }) => Promise<boolean>
  onLoadTeamTags: () => Promise<WhatsAppTeamTag[]>
  onAddLeadTag: (tag: WhatsAppTeamTag) => Promise<boolean>
  onRemoveLeadTag: (tagId: string) => Promise<boolean>
}

export function WhatsAppChatThread({
  conversation,
  messages,
  isLoadingMessages,
  isSending,
  isUploadingMedia,
  isConnectedAndEnabled,
  canRecordAudio,
  canTranscribeAudio,
  canViewTranscription,
  initialDraft,
  onConsumeInitialDraft,
  onBackMobile,
  onOpenLead,
  onOpenLinkLead,
  onUnlinkLead,
  onAssignConversation,
  onStartNewConversation,
  onSendMessage,
  onUploadMedia,
  onLoadContactProfile,
  onEditMessage,
  onDeleteMessage,
  onTranscribeMessage,
  onLoadTeamTags,
  onAddLeadTag,
  onRemoveLeadTag,
}: WhatsAppChatThreadProps) {
  const [draft, setDraft] = useState("")
  const [pendingAttachment, setPendingAttachment] = useState<UploadedWhatsAppMedia | null>(null)
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const [replyTo, setReplyTo] = useState<WhatsAppMessage | null>(null)
  const [editingMessage, setEditingMessage] = useState<WhatsAppMessage | null>(null)
  const [deletingMessage, setDeletingMessage] = useState<WhatsAppMessage | null>(null)
  const [detailsMessage, setDetailsMessage] = useState<WhatsAppMessage | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const composerRef = useRef<HTMLDivElement | null>(null)
  const dragDepthRef = useRef(0)

  const audioDevices = useAudioInputDevices()
  const handleSendRecordedAudio = async (file: File): Promise<boolean> => {
    if (!isConnectedAndEnabled || isUploadingMedia || isSending) return false
    const uploaded = await onUploadMedia(file, "voice_recording")
    if (!uploaded) return false
    const sent = await onSendMessage({
      type: uploaded.type,
      mediaUrl: uploaded.mediaUrl,
      fileName: uploaded.fileName,
      mimeType: uploaded.mimeType,
      replyToMessageId: replyTo?.id ?? null,
    })
    if (sent) {
      setReplyTo(null)
    }
    return Boolean(sent)
  }

  const voiceRecorder = useVoiceRecorder({
    devices: audioDevices.devices,
    selectedDeviceId: audioDevices.selectedDeviceId,
    onPermissionGranted: audioDevices.markPermissionGranted,
    onPermissionDenied: audioDevices.markPermissionDenied,
    onSendAudio: handleSendRecordedAudio,
  })
  const cancelVoiceRecording = voiceRecorder.cancel

  useEffect(() => {
    if (conversation?.id && initialDraft) {
      setDraft(initialDraft)
      onConsumeInitialDraft?.()
    }
  }, [conversation?.id, initialDraft, onConsumeInitialDraft])

  useEffect(() => {
    setPendingAttachment(null)
    setIsDraggingFile(false)
    setReplyTo(null)
    dragDepthRef.current = 0
    cancelVoiceRecording()
  }, [conversation?.id, cancelVoiceRecording])

  // Reavalia a janela de 15 minutos da edição sem depender de novo render dos dados.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (replyTo) {
      composerRef.current?.querySelector("textarea")?.focus()
    }
  }, [replyTo])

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

  const senderLabelFor = (message: WhatsAppMessage) =>
    message.direction === "outbound" ? (message.sentBy?.fullName ?? "Você") : title

  const handlersFor = (message: WhatsAppMessage): WhatsAppMessageActionHandlers => ({
    onDetails: () => setDetailsMessage(message),
    onReply: () => setReplyTo(message),
    onCopy: () => {
      if (!message.content) return
      void navigator.clipboard.writeText(message.content)
      toast.success("Mensagem copiada")
    },
    onTranscribe: () =>
      void onTranscribeMessage(message.id, {
        regenerate: message.transcriptionStatus === "completed",
      }),
    onEdit: () => setEditingMessage(message),
    onDelete: () => setDeletingMessage(message),
  })

  const handleFileSelection = async (file: File | null | undefined, origin?: MediaUploadOrigin) => {
    if (!file || !isConnectedAndEnabled || isUploadingMedia) return
    const uploaded = await onUploadMedia(file, origin)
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
    const replyToMessageId = replyTo?.id ?? null
    if (pendingAttachment) {
      const sent = await onSendMessage({
        type: pendingAttachment.type,
        mediaUrl: pendingAttachment.mediaUrl,
        content: value.trim() || undefined,
        fileName: pendingAttachment.fileName,
        mimeType: pendingAttachment.mimeType,
        replyToMessageId,
      })
      if (sent) {
        setDraft("")
        setPendingAttachment(null)
        setReplyTo(null)
      }
      return
    }

    if (!value.trim()) return
    const sent = await onSendMessage({ type: "text", content: value.trim(), replyToMessageId })
    if (sent) {
      setDraft("")
      setReplyTo(null)
    }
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

      <WhatsAppChatThreadHeader
        conversation={conversation}
        onLoadContactProfile={onLoadContactProfile}
        title={title}
        statusMeta={statusMeta}
        onBackMobile={onBackMobile}
        onOpenLead={onOpenLead}
        onOpenLinkLead={onOpenLinkLead}
        onUnlinkLead={onUnlinkLead}
        onAssignConversation={onAssignConversation}
        onLoadTeamTags={onLoadTeamTags}
        onAddLeadTag={onAddLeadTag}
        onRemoveLeadTag={onRemoveLeadTag}
      />

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div aria-hidden="true" className="whatsapp-chat-pattern pointer-events-none absolute inset-0" />
        <AIConversation
          contentKey={messages.length}
          className="relative flex-1 space-y-3 overflow-y-auto px-3 py-4 md:px-6"
        >
          {isLoadingMessages ? (
            <div role="status" aria-label="Carregando mensagens" className="space-y-3">
              <div className="flex justify-start">
                <ContentSkeleton loading className="h-12 w-56 rounded-2xl" />
              </div>
              <div className="flex justify-end">
                <ContentSkeleton loading className="h-14 w-64 rounded-2xl" />
              </div>
              <div className="flex justify-start">
                <ContentSkeleton loading className="h-16 w-72 rounded-2xl" />
              </div>
              <div className="flex justify-end">
                <ContentSkeleton loading className="h-12 w-48 rounded-2xl" />
              </div>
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
            messages.map((message, index) => {
              const currentDayKey = getMessageDayKey(message.timestamp)
              const prevDayKey = index > 0 ? getMessageDayKey(messages[index - 1].timestamp) : ""
              const showDateDivider = currentDayKey !== "" && (index === 0 || currentDayKey !== prevDayKey)

              return (
                <div key={message.id} className="space-y-3">
                  {showDateDivider ? (
                    <div className="my-2 flex justify-center">
                      <span className="rounded-full border bg-card/95 px-3 py-0.5 text-[11px] font-medium text-muted-foreground shadow-2xs">
                        {formatMessageDayLabel(message.timestamp)}
                      </span>
                    </div>
                  ) : null}
                  <WhatsAppMessageItem
                    message={message}
                    contactName={title}
                    contactAvatarUrl={conversation.contactAvatarUrl}
                    contactPhone={conversation.contactPhone}
                    canEdit={canEditMessage(message, now)}
                    canTranscribeAudio={canTranscribeAudio}
                    canViewTranscription={canViewTranscription}
                    onTranscribeMessage={onTranscribeMessage}
                    showContactAvatar={
                      message.direction === "outbound"
                        ? index === 0 ||
                          showDateDivider ||
                          messages[index - 1]?.direction !== "outbound" ||
                          messages[index - 1]?.sentByProfileId !== message.sentByProfileId
                        : index === 0 ||
                          showDateDivider ||
                          messages[index - 1]?.direction === "outbound"
                    }
                    handlers={handlersFor(message)}
                  />
                </div>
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

        {replyTo ? (
          <WhatsAppReplyBar
            message={replyTo}
            senderLabel={senderLabelFor(replyTo)}
            onCancel={() => setReplyTo(null)}
          />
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

        {pendingAttachment?.type === "audio" ? (
          <div className="flex justify-end px-1 pb-2">
            <WhatsAppAudioBubble
              src={pendingAttachment.mediaUrl}
              seed={pendingAttachment.mediaUrl}
              tone="outbound"
              label="áudio gravado"
            />
          </div>
        ) : null}

        <div ref={composerRef}>
          {canRecordAudio &&
          (voiceRecorder.status === "recording" ||
            voiceRecorder.status === "processing" ||
            voiceRecorder.status === "preview" ||
            voiceRecorder.status === "sending") ? (
            <WhatsAppVoiceComposerBar
              status={voiceRecorder.status}
              elapsedMs={voiceRecorder.elapsedMs}
              liveBars={voiceRecorder.liveBars}
              preview={voiceRecorder.preview}
              onDiscard={voiceRecorder.cancel}
              onPauseToPreview={voiceRecorder.stopToPreview}
              onSendDirect={voiceRecorder.stopAndSend}
              onSendPreview={() => void voiceRecorder.sendPreview()}
              onReRecord={() => void voiceRecorder.start()}
            />
          ) : (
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
            >
              {canRecordAudio ? (
                <WhatsAppVoiceRecorderButton
                  key={conversation.id}
                  disabled={!isConnectedAndEnabled || isSending || isUploadingMedia}
                  status={voiceRecorder.status}
                  devices={audioDevices.devices}
                  selectedDeviceId={audioDevices.selectedDeviceId}
                  permissionState={audioDevices.permissionState}
                  isRequestingPermission={audioDevices.isRequestingPermission}
                  onSelectDevice={audioDevices.selectDevice}
                  onRequestPermission={() => void audioDevices.requestPermission()}
                  onOpenDeviceMenu={() => void audioDevices.refreshDevices()}
                  onStart={() => void voiceRecorder.start()}
                />
              ) : null}
            </AIPromptInput>
          )}
        </div>
      </div>

      <EditMessageDialog
        message={editingMessage}
        onClose={() => setEditingMessage(null)}
        onSave={onEditMessage}
      />
      <DeleteMessageDialog
        message={deletingMessage}
        onClose={() => setDeletingMessage(null)}
        onConfirm={onDeleteMessage}
      />
      <MessageDetailsDialog
        message={detailsMessage}
        senderLabel={detailsMessage ? senderLabelFor(detailsMessage) : null}
        onClose={() => setDetailsMessage(null)}
      />
    </section>
  )
}
