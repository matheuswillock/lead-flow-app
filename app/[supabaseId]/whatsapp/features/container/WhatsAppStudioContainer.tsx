"use client"

import Link from "next/link"
import { Settings, Wifi, WifiOff } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import ContentSkeleton from "@/components/smoothui/content-skeleton"
import { useWhatsAppStudioContext } from "../context/WhatsAppStudioContext"
import { WhatsAppPaywallCard } from "../components/WhatsAppPaywallCard"
import { WhatsAppConversationList } from "../components/WhatsAppConversationList"
import { WhatsAppChatThread } from "../components/WhatsAppChatThread"
import { NewConversationModal } from "../components/NewConversationModal"
import { LinkLeadModal } from "../components/LinkLeadModal"
import { AssignConversationModal } from "../components/AssignConversationModal"

export function WhatsAppStudioContainer() {
  const {
    supabaseId,
    currentUser,
    isPrivilegedRole,
    connectionState,
    conversations,
    selectedConversation,
    selectedConversationId,
    setSelectedConversationId,
    messages,
    operators,
    searchQuery,
    setSearchQuery,
    isLoadingConnection,
    isLoadingConversations,
    isLoadingMessages,
    isSendingMessage,
    isStartingCheckout,
    isNewConversationOpen,
    setIsNewConversationOpen,
    isLinkLeadOpen,
    setIsLinkLeadOpen,
    isAssignModalOpen,
    setIsAssignModalOpen,
    handleStartAddonCheckout,
    handleStartConversation,
    handleSendMessage,
    handleLinkLead,
    handleAssignConversation,
    searchLeads,
  } = useWhatsAppStudioContext()

  if (isLoadingConnection) {
    return (
      <div className="space-y-4 p-4 md:p-6">
        <ContentSkeleton loading className="h-14 w-full rounded-xl" />
        <div className="grid gap-4 md:grid-cols-[340px_1fr]">
          <ContentSkeleton loading className="h-[65vh] w-full rounded-xl" />
          <ContentSkeleton loading className="h-[65vh] w-full rounded-xl" />
        </div>
      </div>
    )
  }

  if (!connectionState?.hasAddonAccess) {
    return (
      <WhatsAppPaywallCard
        isMaster={Boolean(currentUser?.isMaster)}
        isStartingCheckout={isStartingCheckout}
        onStartCheckout={handleStartAddonCheckout}
      />
    )
  }

  const connection = connectionState.connection
  const isConnectedAndEnabled = Boolean(
    connection?.status === "connected" && connection?.isEnabled,
  )

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col overflow-hidden bg-background">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card/60 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <h1 className="font-heading text-lg font-bold tracking-tight md:text-xl">
            WhatsApp Studio
          </h1>
          <Badge variant="secondary">Beta</Badge>
          {isConnectedAndEnabled ? (
            <Badge
              variant="outline"
              className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            >
              <Wifi className="h-3 w-3" />
              {connection?.phoneNumber ? `+${connection.phoneNumber}` : "Conectado"}
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1 text-muted-foreground">
              <WifiOff className="h-3 w-3" />
              Desconectado
            </Badge>
          )}
        </div>

        {connectionState.canManage ? (
          <Button type="button" variant="outline" size="sm" asChild className="min-h-11 gap-1.5">
            <Link href={`/${supabaseId}/whatsapp/configuracoes`}>
              <Settings className="h-4 w-4" />
              Configurar
            </Link>
          </Button>
        ) : null}
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className={
            selectedConversationId ? "hidden h-full w-full md:flex md:w-auto" : "flex h-full w-full md:w-auto"
          }
        >
          <WhatsAppConversationList
            conversations={conversations}
            selectedConversationId={selectedConversationId}
            searchQuery={searchQuery}
            isLoading={isLoadingConversations}
            onSearchChange={setSearchQuery}
            onSelectConversation={setSelectedConversationId}
            onOpenNewConversation={() => setIsNewConversationOpen(true)}
          />
        </div>

        <div
          className={
            selectedConversationId
              ? "flex min-w-0 flex-1"
              : "hidden min-w-0 flex-1 md:flex"
          }
        >
          <WhatsAppChatThread
            supabaseId={supabaseId}
            conversation={selectedConversation}
            messages={messages}
            isLoadingMessages={isLoadingMessages}
            isSending={isSendingMessage}
            isConnectedAndEnabled={isConnectedAndEnabled}
            onBackMobile={() => setSelectedConversationId(null)}
            onOpenLinkLead={() => setIsLinkLeadOpen(true)}
            onOpenAssign={() => setIsAssignModalOpen(true)}
            onSendMessage={handleSendMessage}
          />
        </div>
      </div>

      <NewConversationModal
        open={isNewConversationOpen}
        onOpenChange={setIsNewConversationOpen}
        searchLeads={searchLeads}
        onStartConversation={handleStartConversation}
      />

      <LinkLeadModal
        open={isLinkLeadOpen}
        onOpenChange={setIsLinkLeadOpen}
        currentLeadId={selectedConversation?.leadId ?? null}
        searchLeads={searchLeads}
        onSelectLead={handleLinkLead}
      />

      <AssignConversationModal
        open={isAssignModalOpen}
        onOpenChange={setIsAssignModalOpen}
        conversation={selectedConversation}
        isPrivilegedRole={isPrivilegedRole}
        operators={operators}
        onAssign={handleAssignConversation}
      />
    </div>
  )
}
