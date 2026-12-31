"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { toast } from "@/components/smoothui/toast"
import { useTeamContext } from "@/app/context/TeamContext"
import { useUserContext } from "@/app/context/UserContext"
import { useWhatsAppStudioRealtime } from "@/hooks/useWhatsAppStudioRealtime"
import type { WhatsAppStudioRealtimeEvent } from "@/lib/whatsapp-studio/realtime-topic"
import { whatsAppStudioService } from "../services/WhatsAppStudioService"
import type {
  AssignConversationPayload,
  MediaUploadOrigin,
  SendMessagePayload,
  StartConversationPayload,
} from "../services/IWhatsAppStudioService"
import type {
  WhatsAppConnectionStateResponse,
  WhatsAppConversation,
  WhatsAppMessage,
  WhatsAppTeamLeadOption,
  WhatsAppTeamTag,
} from "./WhatsAppStudioTypes"
import {
  EMPTY_CONVERSATION_LIST_FILTERS,
  type ConversationListFilters,
  type LeadTagOption,
  type TeamMemberOption,
} from "./WhatsAppStudioFilterTypes"

export function useWhatsAppStudioHook() {
  const params = useParams<{ supabaseId: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabaseId = params?.supabaseId ?? ""

  const { activeTeamId } = useTeamContext()
  const { user } = useUserContext()

  const [connectionState, setConnectionState] = useState<WhatsAppConnectionStateResponse | null>(null)
  const [conversations, setConversations] = useState<WhatsAppConversation[]>([])
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<WhatsAppMessage[]>([])

  const [searchQuery, setSearchQuery] = useState("")
  const [conversationFilters, setConversationFilters] = useState<ConversationListFilters>(
    EMPTY_CONVERSATION_LIST_FILTERS,
  )
  const [isLoadingConnection, setIsLoadingConnection] = useState(true)
  const [isLoadingConversations, setIsLoadingConversations] = useState(false)
  const [conversationsError, setConversationsError] = useState<string | null>(null)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  const selectedConversationIdRef = useRef<string | null>(selectedConversationId)
  selectedConversationIdRef.current = selectedConversationId
  const [isMutatingConnection, setIsMutatingConnection] = useState(false)
  const [pendingConnectionAction, setPendingConnectionAction] = useState<"connect" | "disconnect" | "toggle" | null>(null)
  const [isSendingMessage, setIsSendingMessage] = useState(false)
  const [isUploadingMedia, setIsUploadingMedia] = useState(false)
  const [isStartingCheckout, setIsStartingCheckout] = useState(false)

  const [isNewConversationOpen, setIsNewConversationOpen] = useState(false)
  const [isLinkLeadOpen, setIsLinkLeadOpen] = useState(false)
  const [isCreateLeadOpen, setIsCreateLeadOpen] = useState(false)
  const [isCreatingLead, setIsCreatingLead] = useState(false)
  const [pendingShareDraft, setPendingShareDraft] = useState<string | null>(null)
  const consumePendingShareDraft = useCallback(() => setPendingShareDraft(null), [])

  const deepLinkHandledRef = useRef(false)
  const connectionMutationRef = useRef(false)
  const connectionRequestIdRef = useRef(0)
  const prevConnectionStatusRef = useRef<string | null>(null)
  const prevUnreadByConvRef = useRef<Map<string, number> | null>(null)

  const selectedConversation = useMemo(
    () => conversations.find((item) => item.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId],
  )

  const totalUnreadCount = useMemo(
    () => conversations.reduce((sum, item) => sum + (item.unreadCount ?? 0), 0),
    [conversations],
  )

  const loadConnectionState = useCallback(async () => {
    if (!activeTeamId || connectionMutationRef.current) return null
    const requestId = ++connectionRequestIdRef.current
    try {
      const state = await whatsAppStudioService.getConnectionState(activeTeamId)
      if (requestId === connectionRequestIdRef.current && !connectionMutationRef.current) {
        setConnectionState(state)
      }
      return state
    } catch (error) {
      if (requestId === connectionRequestIdRef.current && !connectionMutationRef.current) {
        toast.error(error instanceof Error ? error.message : "Erro ao carregar conexão")
      }
      return null
    } finally {
      setIsLoadingConnection(false)
    }
  }, [activeTeamId])

  const notifyUnreadChanges = useCallback(
    (items: WhatsAppConversation[]) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("whatsapp-studio:unread-changed"))
      }

      const previous = prevUnreadByConvRef.current
      const nextMap = new Map<string, number>()
      for (const item of items) {
        nextMap.set(item.id, item.unreadCount ?? 0)
      }
      prevUnreadByConvRef.current = nextMap

      if (!previous) return

      for (const item of items) {
        const prevCount = previous.get(item.id) ?? 0
        const currentCount = item.unreadCount ?? 0
        if (currentCount > prevCount && item.id !== selectedConversationId) {
          const senderLabel = item.lead?.name || item.contactName || `+${item.contactPhone}`
          const preview = item.lastMessagePreview ? `: ${item.lastMessagePreview}` : ""
          toast.info(`Nova mensagem de ${senderLabel}${preview}`)
        }
      }
    },
    [selectedConversationId],
  )

  const loadConversations = useCallback(
    async (searchOverride?: string, options?: { silent?: boolean }) => {
      if (!activeTeamId) return
      if (!options?.silent) setIsLoadingConversations(true)
      try {
        if (!options?.silent) setConversationsError(null)
        const result = await whatsAppStudioService.listConversations(activeTeamId, {
          search: searchOverride ?? searchQuery,
          limit: 50,
          filters: conversationFilters,
        })
        setConversations(result.conversations)
        notifyUnreadChanges(result.conversations)
      } catch (error) {
        if (!options?.silent) {
          setConversationsError(error instanceof Error ? error.message : "Erro ao listar conversas")
        }
      } finally {
        if (!options?.silent) setIsLoadingConversations(false)
      }
    },
    [activeTeamId, notifyUnreadChanges, searchQuery, conversationFilters],
  )

  const loadMessages = useCallback(
    async (conversationId: string, options?: { silent?: boolean }) => {
      if (!activeTeamId) return
      if (!options?.silent) setIsLoadingMessages(true)
      try {
        const result = await whatsAppStudioService.listMessages(activeTeamId, conversationId, {
          limit: 60,
        })
        if (selectedConversationIdRef.current !== conversationId) return
        setMessages(result.messages)
        await whatsAppStudioService.markAsRead(activeTeamId, conversationId).catch(() => null)
        setConversations((prev) =>
          prev.map((item) => (item.id === conversationId ? { ...item, unreadCount: 0 } : item)),
        )
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("whatsapp-studio:unread-changed"))
        }
      } catch (error) {
        if (!options?.silent && selectedConversationIdRef.current === conversationId) {
          toast.error(error instanceof Error ? error.message : "Erro ao carregar mensagens")
        }
      } finally {
        if (!options?.silent && selectedConversationIdRef.current === conversationId) {
          setIsLoadingMessages(false)
        }
      }
    },
    [activeTeamId],
  )

  useEffect(() => {
    void loadConnectionState()
  }, [loadConnectionState])

  useEffect(() => {
    if (!activeTeamId || !connectionState?.hasAddonAccess) return
    const timer = setTimeout(() => {
      void loadConversations(searchQuery)
    }, 220)
    return () => clearTimeout(timer)
  }, [activeTeamId, connectionState?.hasAddonAccess, searchQuery, loadConversations])

  useEffect(() => {
    if (selectedConversationId) {
      setMessages([])
      setIsLoadingMessages(true)
      void loadMessages(selectedConversationId)
    } else {
      setMessages([])
      setIsLoadingMessages(false)
    }
  }, [selectedConversationId, loadMessages])

  useEffect(() => {
    const currentStatus = connectionState?.connection?.status ?? null
    const previousStatus = prevConnectionStatusRef.current
    prevConnectionStatusRef.current = currentStatus
    if (previousStatus === "connecting" && currentStatus === "connected") {
      toast.success("WhatsApp conectado com sucesso!")
    }
  }, [connectionState?.connection?.status])

  useEffect(() => {
    if (connectionState?.connection?.status !== "connecting") return
    const interval = setInterval(() => {
      void loadConnectionState()
    }, 4000)
    return () => clearInterval(interval)
  }, [connectionState?.connection?.status, loadConnectionState])

  useEffect(() => {
    if (!activeTeamId || !connectionState?.hasAddonAccess) return
    if (connectionState.connection?.status !== "connected") return
    const interval = setInterval(() => {
      void loadConversations(undefined, { silent: true })
    }, 30000)
    return () => clearInterval(interval)
  }, [
    activeTeamId,
    connectionState?.hasAddonAccess,
    connectionState?.connection?.status,
    loadConversations,
  ])

  useEffect(() => {
    if (!activeTeamId || !selectedConversationId) return
    if (connectionState?.connection?.status !== "connected") return
    const interval = setInterval(() => {
      void loadMessages(selectedConversationId, { silent: true })
    }, 30000)
    return () => clearInterval(interval)
  }, [activeTeamId, selectedConversationId, connectionState?.connection?.status, loadMessages])

  const hasPendingTranscription = messages.some(
    (item) => item.transcriptionStatus === "pending" || item.transcriptionStatus === "processing",
  )

  useEffect(() => {
    if (!activeTeamId || !selectedConversationId || !hasPendingTranscription) return
    const interval = setInterval(() => {
      void loadMessages(selectedConversationId, { silent: true })
    }, 2500)
    return () => clearInterval(interval)
  }, [activeTeamId, selectedConversationId, hasPendingTranscription, loadMessages])

  const handleRealtimeEvent = useCallback(
    (event: WhatsAppStudioRealtimeEvent) => {
      if (event.type === "connection") {
        void loadConnectionState()
        return
      }
      if (event.type === "message") {
        void loadConversations(undefined, { silent: true })
        if (selectedConversationId && event.conversationId === selectedConversationId) {
          void loadMessages(selectedConversationId, { silent: true })
        }
        return
      }
      if ((event.type === "message_status" || event.type === "message_changed") && selectedConversationId) {
        void loadMessages(selectedConversationId, { silent: true })
      }
    },
    [loadConnectionState, loadConversations, loadMessages, selectedConversationId],
  )

  useWhatsAppStudioRealtime({
    enabled: Boolean(activeTeamId && connectionState?.hasAddonAccess),
    teamId: activeTeamId ?? null,
    onEvent: handleRealtimeEvent,
  })

  useEffect(() => {
    if (deepLinkHandledRef.current || !activeTeamId || !connectionState?.hasAddonAccess) return
    const leadId = searchParams?.get("leadId")
    const conversationId = searchParams?.get("conversationId")
    const phone = searchParams?.get("phone")
    const text = searchParams?.get("text")

    if (text && text.trim().length > 0) {
      setPendingShareDraft(text)
    }

    if (conversationId) {
      deepLinkHandledRef.current = true
      setSelectedConversationId(conversationId)
      return
    }
    if (leadId) {
      deepLinkHandledRef.current = true
      void whatsAppStudioService
        .startOrGetConversation(activeTeamId, { leadId })
        .then(({ conversation }) => {
          setConversations((prev) => {
            const exists = prev.some((c) => c.id === conversation.id)
            return exists ? prev : [conversation, ...prev]
          })
          setSelectedConversationId(conversation.id)
        })
        .catch((error) => {
          toast.error(error instanceof Error ? error.message : "Não foi possível abrir conversa do lead")
        })
      return
    }
    if (phone) {
      deepLinkHandledRef.current = true
      void whatsAppStudioService
        .startOrGetConversation(activeTeamId, { phone })
        .then(({ conversation }) => {
          setConversations((prev) => {
            const exists = prev.some((c) => c.id === conversation.id)
            return exists ? prev : [conversation, ...prev]
          })
          setSelectedConversationId(conversation.id)
        })
        .catch((error) => {
          toast.error(error instanceof Error ? error.message : "Não foi possível abrir conversa pelo telefone")
        })
      return
    }
    if (text && text.trim().length > 0) {
      deepLinkHandledRef.current = true
      toast.info("Selecione uma conversa para enviar a mensagem compartilhada.")
    }
  }, [activeTeamId, connectionState?.hasAddonAccess, searchParams])

  const handleStartAddonCheckout = useCallback(
    async (billingCycle?: "monthly" | "quarterly" | "semiannual" | "annual") => {
      if (!activeTeamId) return
      setIsStartingCheckout(true)
      try {
        const { checkoutUrl } = await whatsAppStudioService.createAddonCheckout(
          activeTeamId,
          billingCycle,
        )
        router.push(checkoutUrl)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao iniciar checkout")
      } finally {
        setIsStartingCheckout(false)
      }
    },
    [activeTeamId, router],
  )

  const handleConnect = useCallback(async () => {
    if (!activeTeamId || connectionMutationRef.current) return
    connectionMutationRef.current = true
    connectionRequestIdRef.current += 1
    setIsMutatingConnection(true)
    setPendingConnectionAction("connect")
    try {
      const next = await whatsAppStudioService.connect(activeTeamId)
      setConnectionState(next)
    } catch {
      toast.error("Não foi possível gerar um QR Code no momento. Tente novamente em instantes.")
    } finally {
      connectionMutationRef.current = false
      setPendingConnectionAction(null)
      setIsMutatingConnection(false)
    }
  }, [activeTeamId])

  const handleDisconnect = useCallback(async () => {
    if (!activeTeamId || connectionMutationRef.current) return
    connectionMutationRef.current = true
    connectionRequestIdRef.current += 1
    setIsMutatingConnection(true)
    setPendingConnectionAction("disconnect")
    try {
      const next = await whatsAppStudioService.disconnect(activeTeamId)
      setConnectionState(next)
      toast.success("WhatsApp desconectado")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao desconectar")
    } finally {
      connectionMutationRef.current = false
      setPendingConnectionAction(null)
      setIsMutatingConnection(false)
    }
  }, [activeTeamId])

  const handleToggleEnabled = useCallback(
    async (isEnabled: boolean) => {
      if (!activeTeamId || connectionMutationRef.current) return
      connectionMutationRef.current = true
      connectionRequestIdRef.current += 1
      setIsMutatingConnection(true)
      setPendingConnectionAction("toggle")
      try {
        const next = await whatsAppStudioService.toggleEnabled(activeTeamId, isEnabled)
        setConnectionState(next)
        toast.success(isEnabled ? "WhatsApp Studio ativado" : "WhatsApp Studio desativado")
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao alterar estado")
      } finally {
        connectionMutationRef.current = false
        setPendingConnectionAction(null)
        setIsMutatingConnection(false)
      }
    },
    [activeTeamId],
  )

  const handleStartConversation = useCallback(
    async (payload: StartConversationPayload) => {
      if (!activeTeamId) return null
      try {
        const result = await whatsAppStudioService.startOrGetConversation(activeTeamId, payload)
        setConversations((prev) => {
          const filtered = prev.filter((item) => item.id !== result.conversation.id)
          return [result.conversation, ...filtered]
        })
        setSelectedConversationId(result.conversation.id)
        setIsNewConversationOpen(false)
        return result.conversation
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao iniciar conversa")
        return null
      }
    },
    [activeTeamId],
  )

  const handleSendMessage = useCallback(
    async (payload: SendMessagePayload) => {
      if (!activeTeamId || !selectedConversationId) return null
      setIsSendingMessage(true)
      try {
        const created = await whatsAppStudioService.sendMessage(
          activeTeamId,
          selectedConversationId,
          payload,
        )
        setMessages((prev) => [...prev, created])
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === selectedConversationId
              ? {
                  ...conv,
                  lastMessagePreview: created.content || `[${created.type}]`,
                  lastMessageAt: created.timestamp,
                }
              : conv,
          ),
        )
        return created
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao enviar mensagem")
        return null
      } finally {
        setIsSendingMessage(false)
      }
    },
    [activeTeamId, selectedConversationId],
  )

  const handleUploadMedia = useCallback(
    async (file: File, origin?: MediaUploadOrigin) => {
      if (!activeTeamId || !selectedConversationId) return null
      setIsUploadingMedia(true)
      try {
        return await whatsAppStudioService.uploadConversationMedia(
          activeTeamId,
          selectedConversationId,
          file,
          origin,
        )
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao enviar arquivo")
        return null
      } finally {
        setIsUploadingMedia(false)
      }
    },
    [activeTeamId, selectedConversationId],
  )

  const handleLoadContactProfile = useCallback(async (conversationId: string) => {
    if (!activeTeamId) throw new Error("Selecione um time para consultar o perfil")
    const profile = await whatsAppStudioService.getContactProfile(activeTeamId, conversationId)
    if (profile.avatar) {
      setConversations((prev) =>
        prev.map((item) =>
          item.id === conversationId && item.contactAvatarUrl !== profile.avatar
            ? { ...item, contactAvatarUrl: profile.avatar }
            : item,
        ),
      )
    }
    return profile
  }, [activeTeamId])

  const handleLinkLead = useCallback(
    async (leadId: string | null, action: "link" | "unlink" = "link") => {
      if (!activeTeamId || !selectedConversationId) return
      try {
        const updated = await whatsAppStudioService.linkLead(
          activeTeamId,
          selectedConversationId,
          leadId,
          action,
        )
        setConversations((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        )
        setIsLinkLeadOpen(false)
        toast.success(
          action === "unlink"
            ? "Lead desvinculado da conversa"
            : leadId
              ? "Lead atrelado à conversa"
              : "Leads desvinculados",
        )
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao atualizar vínculo")
      }
    },
    [activeTeamId, selectedConversationId],
  )

  const handleUnlinkLead = useCallback(
    (leadId: string) => handleLinkLead(leadId, "unlink"),
    [handleLinkLead],
  )

  const handleAssignConversation = useCallback(
    async (payload: AssignConversationPayload) => {
      if (!activeTeamId || !selectedConversationId) return
      try {
        const updated = await whatsAppStudioService.assignConversation(
          activeTeamId,
          selectedConversationId,
          payload,
        )
        setConversations((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        )
        toast.success("Atribuição atualizada")
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao atribuir conversa")
      }
    },
    [activeTeamId, selectedConversationId],
  )

  const searchLeads = useCallback(
    async (query?: string): Promise<WhatsAppTeamLeadOption[]> => {
      if (!activeTeamId) return []
      return whatsAppStudioService.searchTeamLeads(supabaseId, activeTeamId, query)
    },
    [activeTeamId, supabaseId],
  )

  // --- chat-thread ---
  const handleEditMessage = useCallback(
    async (messageId: string, content: string) => {
      if (!activeTeamId || !selectedConversationId) return false
      try {
        const patch = await whatsAppStudioService.editMessage(
          activeTeamId,
          selectedConversationId,
          messageId,
          content,
        )
        setMessages((prev) =>
          prev.map((item) =>
            item.id === messageId
              ? { ...item, content: patch.content ?? content, editedAt: patch.editedAt ?? item.editedAt }
              : item,
          ),
        )
        toast.success("Mensagem editada")
        return true
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não foi possível editar a mensagem")
        return false
      }
    },
    [activeTeamId, selectedConversationId],
  )

  const handleDeleteMessage = useCallback(
    async (messageId: string) => {
      if (!activeTeamId || !selectedConversationId) return false
      try {
        const patch = await whatsAppStudioService.deleteMessage(
          activeTeamId,
          selectedConversationId,
          messageId,
        )
        setMessages((prev) =>
          prev.map((item) =>
            item.id === messageId
              ? { ...item, content: null, mediaUrl: null, deletedAt: patch.deletedAt ?? new Date().toISOString() }
              : item,
          ),
        )
        toast.success("Mensagem apagada")
        return true
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não foi possível apagar a mensagem")
        return false
      }
    },
    [activeTeamId, selectedConversationId],
  )

  const handleTranscribeMessage = useCallback(
    async (messageId: string, options?: { regenerate?: boolean }) => {
      if (!activeTeamId || !selectedConversationId) return false
      const regenerate = Boolean(options?.regenerate)
      setMessages((prev) =>
        prev.map((item) =>
          item.id === messageId && (regenerate || item.transcriptionStatus !== "completed")
            ? { ...item, transcriptionStatus: "pending", transcriptionError: null }
            : item,
        ),
      )
      try {
        const result = await whatsAppStudioService.transcribeMessage(
          activeTeamId,
          selectedConversationId,
          messageId,
          { regenerate },
        )
        setMessages((prev) =>
          prev.map((item) =>
            item.id === messageId
              ? {
                  ...item,
                  transcription: result.transcription ?? item.transcription ?? null,
                  transcriptionStatus: result.transcriptionStatus,
                  transcriptionError: result.transcriptionError,
                  transcribedAt: result.transcribedAt ?? item.transcribedAt ?? null,
                  transcriptionAttempts:
                    result.transcriptionAttempts ?? item.transcriptionAttempts ?? 0,
                }
              : item,
          ),
        )
        return true
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Não foi possível iniciar a transcrição"
        setMessages((prev) =>
          prev.map((item) =>
            item.id === messageId && item.transcriptionStatus === "pending"
              ? {
                  ...item,
                  transcriptionStatus: item.transcription ? "completed" : "failed",
                  transcriptionError: item.transcription ? null : message,
                }
              : item,
          ),
        )
        toast.error(message)
        return false
      }
    },
    [activeTeamId, selectedConversationId],
  )

  const listTeamLeadTags = useCallback(async (): Promise<WhatsAppTeamTag[]> => {
    if (!activeTeamId) return []
    try {
      return await whatsAppStudioService.listTeamLeadTags(supabaseId, activeTeamId)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao carregar etiquetas")
      return []
    }
  }, [activeTeamId, supabaseId])

  const updateSelectedLeadTags = useCallback(
    (update: (tags: WhatsAppTeamTag[]) => WhatsAppTeamTag[]) => {
      if (!selectedConversationId) return
      setConversations((prev) =>
        prev.map((item) =>
          item.id === selectedConversationId && item.lead
            ? { ...item, lead: { ...item.lead, tags: update(item.lead.tags) } }
            : item,
        ),
      )
    },
    [selectedConversationId],
  )

  const handleAddLeadTag = useCallback(
    async (tag: WhatsAppTeamTag) => {
      const leadId = selectedConversation?.lead?.id
      if (!activeTeamId || !leadId) return false
      try {
        await whatsAppStudioService.addLeadTag(supabaseId, activeTeamId, leadId, tag.id)
        updateSelectedLeadTags((tags) =>
          tags.some((item) => item.id === tag.id) ? tags : [...tags, tag],
        )
        return true
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao adicionar etiqueta")
        return false
      }
    },
    [activeTeamId, selectedConversation?.lead?.id, supabaseId, updateSelectedLeadTags],
  )

  const handleRemoveLeadTag = useCallback(
    async (tagId: string) => {
      const leadId = selectedConversation?.lead?.id
      if (!activeTeamId || !leadId) return false
      try {
        await whatsAppStudioService.removeLeadTag(supabaseId, activeTeamId, leadId, tagId)
        updateSelectedLeadTags((tags) => tags.filter((item) => item.id !== tagId))
        return true
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao remover etiqueta")
        return false
      }
    },
    [activeTeamId, selectedConversation?.lead?.id, supabaseId, updateSelectedLeadTags],
  )

  const conversationListCatalog = useConversationListCatalog({
    supabaseId,
    teamId: activeTeamId ?? null,
    enabled: Boolean(activeTeamId && connectionState?.hasAddonAccess),
  })

  // --- create-lead ---
  const handleCreateLeadAndLink = useCallback(
    async (payload: { name: string; phone?: string | null }) => {
      if (!activeTeamId || !selectedConversationId) return false
      setIsCreatingLead(true)
      try {
        const updated = await whatsAppStudioService.createLeadAndLink(
          supabaseId,
          activeTeamId,
          selectedConversationId,
          payload,
        )
        setConversations((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        )
        toast.success("Lead criado e atrelado à conversa")
        return true
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao criar lead")
        return false
      } finally {
        setIsCreatingLead(false)
      }
    },
    [activeTeamId, selectedConversationId, supabaseId],
  )

  return {
    ...conversationListCatalog,
    conversationFilters,
    setConversationFilters,
    supabaseId,
    activeTeamId,
    currentUser: user,
    connectionState,
    conversations,
    selectedConversation,
    selectedConversationId,
    setSelectedConversationId,
    pendingShareDraft,
    consumePendingShareDraft,
    messages,
    totalUnreadCount,
    searchQuery,
    setSearchQuery,
    isLoadingConnection,
    isLoadingConversations,
    conversationsError,
    isLoadingMessages,
    isMutatingConnection,
    pendingConnectionAction,
    isSendingMessage,
    isUploadingMedia,
    isStartingCheckout,
    isNewConversationOpen,
    setIsNewConversationOpen,
    isLinkLeadOpen,
    setIsLinkLeadOpen,
    isCreateLeadOpen,
    setIsCreateLeadOpen,
    isCreatingLead,
    loadConnectionState,
    loadConversations,
    handleStartAddonCheckout,
    handleConnect,
    handleDisconnect,
    handleToggleEnabled,
    handleStartConversation,
    handleSendMessage,
    handleUploadMedia,
    handleLoadContactProfile,
    handleLinkLead,
    handleUnlinkLead,
    handleCreateLeadAndLink,
    handleAssignConversation,
    searchLeads,
    handleEditMessage,
    handleDeleteMessage,
    handleTranscribeMessage,
    listTeamLeadTags,
    handleAddLeadTag,
    handleRemoveLeadTag,
  }
}

// --- conversation-list ---
interface ConversationListCatalogOptions {
  supabaseId: string
  teamId: string | null
  enabled: boolean
}

export function useConversationListCatalog({
  supabaseId,
  teamId,
  enabled,
}: ConversationListCatalogOptions) {
  const [tags, setTags] = useState<LeadTagOption[]>([])
  const [members, setMembers] = useState<TeamMemberOption[]>([])
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false)

  const reloadCatalog = useCallback(async () => {
    if (!teamId) return
    setIsLoadingCatalog(true)
    try {
      const [loadedTags, loadedMembers] = await Promise.all([
        whatsAppStudioService.listTeamTags(supabaseId, teamId),
        whatsAppStudioService.listTeamMemberOptions(supabaseId, teamId),
      ])
      setTags(loadedTags)
      setMembers(loadedMembers)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao carregar filtros")
    } finally {
      setIsLoadingCatalog(false)
    }
  }, [supabaseId, teamId])

  useEffect(() => {
    if (!enabled) return
    void reloadCatalog()
  }, [enabled, reloadCatalog])

  const createTag = useCallback(
    async (name: string, color: string) => {
      if (!teamId) throw new Error("Time não selecionado")
      const created = await whatsAppStudioService.createTeamTag(supabaseId, teamId, { name, color })
      setTags((prev) => [...prev, created])
      return created
    },
    [supabaseId, teamId],
  )

  const updateTag = useCallback(
    async (tagId: string, name: string, color: string) => {
      if (!teamId) throw new Error("Time não selecionado")
      const updated = await whatsAppStudioService.updateTeamTag(supabaseId, teamId, tagId, { name, color })
      setTags((prev) => prev.map((tag) => (tag.id === tagId ? updated : tag)))
      return updated
    },
    [supabaseId, teamId],
  )

  const deleteTag = useCallback(
    async (tagId: string) => {
      if (!teamId) throw new Error("Time não selecionado")
      await whatsAppStudioService.deleteTeamTag(supabaseId, teamId, tagId)
      setTags((prev) => prev.filter((tag) => tag.id !== tagId))
    },
    [supabaseId, teamId],
  )

  return { tags, members, isLoadingCatalog, reloadCatalog, createTag, updateTag, deleteTag }
}
