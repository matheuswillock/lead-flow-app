"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { toast } from "@/components/smoothui/toast"
import { useTeamContext } from "@/app/context/TeamContext"
import { useUserContext } from "@/app/context/UserContext"
import { whatsAppStudioService } from "../services/WhatsAppStudioService"
import type {
  AssignConversationPayload,
  SendMessagePayload,
  StartConversationPayload,
} from "../services/IWhatsAppStudioService"
import type {
  WhatsAppConnectionStateResponse,
  WhatsAppConversation,
  WhatsAppMessage,
  WhatsAppTeamLeadOption,
  WhatsAppTeamOperatorOption,
} from "./WhatsAppStudioTypes"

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
  const [operators, setOperators] = useState<WhatsAppTeamOperatorOption[]>([])

  const [searchQuery, setSearchQuery] = useState("")
  const [isLoadingConnection, setIsLoadingConnection] = useState(true)
  const [isLoadingConversations, setIsLoadingConversations] = useState(false)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  const [isMutatingConnection, setIsMutatingConnection] = useState(false)
  const [pendingConnectionAction, setPendingConnectionAction] = useState<"connect" | "disconnect" | "toggle" | null>(null)
  const [isSendingMessage, setIsSendingMessage] = useState(false)
  const [isStartingCheckout, setIsStartingCheckout] = useState(false)

  const [isNewConversationOpen, setIsNewConversationOpen] = useState(false)
  const [isLinkLeadOpen, setIsLinkLeadOpen] = useState(false)
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false)

  const deepLinkHandledRef = useRef(false)
  const connectionMutationRef = useRef(false)
  const connectionRequestIdRef = useRef(0)

  const selectedConversation = useMemo(
    () => conversations.find((item) => item.id === selectedConversationId) ?? null,
    [conversations, selectedConversationId],
  )

  const totalUnreadCount = useMemo(
    () => conversations.reduce((sum, item) => sum + (item.unreadCount ?? 0), 0),
    [conversations],
  )

  const isPrivilegedRole = useMemo(() => {
    if (!user) return false
    if (user.isMaster) return true
    return user.role === "manager" || user.role === "backoffice"
  }, [user])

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

  const loadConversations = useCallback(
    async (searchOverride?: string) => {
      if (!activeTeamId) return
      setIsLoadingConversations(true)
      try {
        const result = await whatsAppStudioService.listConversations(activeTeamId, {
          search: searchOverride ?? searchQuery,
          limit: 50,
        })
        setConversations(result.conversations)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao listar conversas")
      } finally {
        setIsLoadingConversations(false)
      }
    },
    [activeTeamId, searchQuery],
  )

  const loadMessages = useCallback(
    async (conversationId: string) => {
      if (!activeTeamId) return
      setIsLoadingMessages(true)
      try {
        const result = await whatsAppStudioService.listMessages(activeTeamId, conversationId, {
          limit: 60,
        })
        setMessages(result.messages)
        await whatsAppStudioService.markAsRead(activeTeamId, conversationId).catch(() => null)
        setConversations((prev) =>
          prev.map((item) => (item.id === conversationId ? { ...item, unreadCount: 0 } : item)),
        )
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao carregar mensagens")
      } finally {
        setIsLoadingMessages(false)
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
    if (!activeTeamId || !connectionState?.hasAddonAccess || !isPrivilegedRole) return
    void whatsAppStudioService.listTeamOperators(supabaseId, activeTeamId).then(setOperators)
  }, [activeTeamId, connectionState?.hasAddonAccess, isPrivilegedRole, supabaseId])

  useEffect(() => {
    if (selectedConversationId) {
      void loadMessages(selectedConversationId)
    } else {
      setMessages([])
    }
  }, [selectedConversationId, loadMessages])

  useEffect(() => {
    if (connectionState?.connection?.status !== "connecting") return
    const interval = setInterval(() => {
      void loadConnectionState()
    }, 4000)
    return () => clearInterval(interval)
  }, [connectionState?.connection?.status, loadConnectionState])

  useEffect(() => {
    if (deepLinkHandledRef.current || !activeTeamId || !connectionState?.hasAddonAccess) return
    const leadId = searchParams?.get("leadId")
    const conversationId = searchParams?.get("conversationId")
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
    }
  }, [activeTeamId, connectionState?.hasAddonAccess, searchParams])

  const handleStartAddonCheckout = useCallback(async () => {
    if (!activeTeamId) return
    setIsStartingCheckout(true)
    try {
      const { checkoutUrl } = await whatsAppStudioService.createAddonCheckout(activeTeamId)
      router.push(checkoutUrl)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao iniciar checkout")
    } finally {
      setIsStartingCheckout(false)
    }
  }, [activeTeamId, router])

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

  const handleLinkLead = useCallback(
    async (leadId: string | null) => {
      if (!activeTeamId || !selectedConversationId) return
      try {
        const updated = await whatsAppStudioService.linkLead(
          activeTeamId,
          selectedConversationId,
          leadId,
        )
        setConversations((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        )
        setIsLinkLeadOpen(false)
        toast.success(leadId ? "Lead atrelado à conversa" : "Lead desvinculado")
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Erro ao atualizar vínculo")
      }
    },
    [activeTeamId, selectedConversationId],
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
        setIsAssignModalOpen(false)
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

  return {
    supabaseId,
    activeTeamId,
    currentUser: user,
    isPrivilegedRole,
    connectionState,
    conversations,
    selectedConversation,
    selectedConversationId,
    setSelectedConversationId,
    messages,
    operators,
    totalUnreadCount,
    searchQuery,
    setSearchQuery,
    isLoadingConnection,
    isLoadingConversations,
    isLoadingMessages,
    isMutatingConnection,
    pendingConnectionAction,
    isSendingMessage,
    isStartingCheckout,
    isNewConversationOpen,
    setIsNewConversationOpen,
    isLinkLeadOpen,
    setIsLinkLeadOpen,
    isAssignModalOpen,
    setIsAssignModalOpen,
    loadConnectionState,
    loadConversations,
    handleStartAddonCheckout,
    handleConnect,
    handleDisconnect,
    handleToggleEnabled,
    handleStartConversation,
    handleSendMessage,
    handleLinkLead,
    handleAssignConversation,
    searchLeads,
  }
}
