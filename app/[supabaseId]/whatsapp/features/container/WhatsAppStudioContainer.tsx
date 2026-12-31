"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import { Settings } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/reui/tooltip"
import ContentSkeleton from "@/components/smoothui/content-skeleton"
import { toast } from "@/components/smoothui/toast"
import LeadDialog from "@/app/[supabaseId]/components/LeadDialog"
import type { Lead } from "@/app/[supabaseId]/board/features/context/BoardTypes"
import type { FinalizeContractData } from "@/app/[supabaseId]/board/features/container/FinalizeContractDialog"
import { useTeamContext } from "@/app/context/TeamContext"
import { useUserContext } from "@/app/context/UserContext"
import { whatsAppStudioService } from "../services/WhatsAppStudioService"
import { useWhatsAppStudioContext } from "../context/WhatsAppStudioContext"
import { ConnectionStatusIcon } from "../components/ConnectionStatusIcon"
import { WhatsAppConnectionPendingCard } from "../components/WhatsAppConnectionPendingCard"
import { WhatsAppPaywallCard } from "../components/WhatsAppPaywallCard"
import { WhatsAppConversationList } from "../components/WhatsAppConversationList"
import { WhatsAppChatThread } from "../components/WhatsAppChatThread"
import { NewConversationModal } from "../components/NewConversationModal"
import { LinkLeadModal } from "../components/LinkLeadModal"
import { CreateLeadFromConversationDialog } from "../components/CreateLeadFromConversationDialog"

export function WhatsAppStudioContainer() {
  const {
    supabaseId,
    currentUser,
    connectionState,
    conversations,
    selectedConversation,
    selectedConversationId,
    setSelectedConversationId,
    pendingShareDraft,
    consumePendingShareDraft,
    messages,
    members,
    tags,
    createTag,
    deleteTag,
    updateTag,
    conversationFilters,
    setConversationFilters,
    searchQuery,
    setSearchQuery,
    isLoadingConnection,
    isLoadingConversations,
    conversationsError,
    loadConversations,
    isLoadingMessages,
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
    handleCreateLeadAndLink,
    handleStartAddonCheckout,
    handleStartConversation,
    handleSendMessage,
    handleUploadMedia,
    handleLoadContactProfile,
    handleLinkLead,
    handleUnlinkLead,
    handleAssignConversation,
    searchLeads,
    handleEditMessage,
    handleDeleteMessage,
    handleTranscribeMessage,
    listTeamLeadTags,
    handleAddLeadTag,
    handleRemoveLeadTag,
  } = useWhatsAppStudioContext()
  const { activeTeamId } = useTeamContext()
  const { user, isLoading: userLoading } = useUserContext()
  const [leadDialogOpen, setLeadDialogOpen] = useState(false)
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null)
  const [isLoadingLead, setIsLoadingLead] = useState(false)

  const handleOpenLead = useCallback(
    async (leadId: string) => {
      if (!activeTeamId) return
      setIsLoadingLead(true)
      try {
        const lead = await whatsAppStudioService.getLeadById(supabaseId, activeTeamId, leadId)
        if (!lead) {
          toast.error("Lead não encontrado")
          return
        }
        setSelectedLead(lead)
        setLeadDialogOpen(true)
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Não foi possível abrir os dados do lead",
        )
      } finally {
        setIsLoadingLead(false)
      }
    },
    [activeTeamId, supabaseId],
  )

  const handleRefreshOpenLead = useCallback(async () => {
    await loadConversations()
    if (!selectedLead || !activeTeamId) return
    try {
      const updated = await whatsAppStudioService.getLeadById(
        supabaseId,
        activeTeamId,
        selectedLead.id,
      )
      if (updated) setSelectedLead(updated)
    } catch {
      // mantém o lead atual em caso de falha silenciosa
    }
  }, [activeTeamId, loadConversations, selectedLead, supabaseId])

  const noopFinalizeContract = useCallback(
    async (_leadId: string, _data: FinalizeContractData) => Promise.resolve(),
    [],
  )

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
        addonOffer={connectionState?.addonOffer}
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
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex items-center gap-2.5">
          <h1 className="font-heading text-lg font-bold tracking-tight md:text-xl">
            WhatsApp Studio
          </h1>
          <Badge variant="secondary">Beta</Badge>
          <ConnectionStatusIcon
            isConnected={isConnectedAndEnabled}
            phoneNumber={connection?.phoneNumber ?? null}
          />
        </div>

        {connectionState.canManage ? (
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  asChild
                  className="min-h-11 min-w-11"
                >
                  <Link
                    href={`/${supabaseId}/whatsapp/configuracoes`}
                    aria-label="Configurações do WhatsApp Studio"
                  >
                    <Settings aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Configurações</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : null}
      </header>

      {!isConnectedAndEnabled ? (
        <WhatsAppConnectionPendingCard
          supabaseId={supabaseId}
          isMaster={Boolean(currentUser?.isMaster)}
          status={connection?.status ?? null}
          isEnabled={Boolean(connection?.isEnabled)}
          disconnectedReason={connection?.disconnectedReason ?? null}
        />
      ) : (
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
            loadError={conversationsError}
            hasActiveFilters={Object.values(conversationFilters).some((values) => values.length > 0)}
            tags={tags}
            members={members}
            onSearchChange={setSearchQuery}
            onFiltersChange={setConversationFilters}
            onSelectConversation={setSelectedConversationId}
            onOpenNewConversation={() => setIsNewConversationOpen(true)}
            onCreateTag={createTag}
            onUpdateTag={updateTag}
            onDeleteTag={deleteTag}
            onRetry={() => loadConversations()}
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
            conversation={selectedConversation}
            messages={messages}
            isLoadingMessages={isLoadingMessages}
            isSending={isSendingMessage}
            isUploadingMedia={isUploadingMedia}
            isConnectedAndEnabled={isConnectedAndEnabled}
            onBackMobile={() => setSelectedConversationId(null)}
            onOpenLead={handleOpenLead}
            onOpenLinkLead={() => setIsLinkLeadOpen(true)}
            onUnlinkLead={handleUnlinkLead}
            onStartNewConversation={() => setIsNewConversationOpen(true)}
            onSendMessage={handleSendMessage}
            onUploadMedia={handleUploadMedia}
            onLoadContactProfile={handleLoadContactProfile}
            canRecordAudio={Boolean(connectionState?.features?.audioRecording)}
            canTranscribeAudio={Boolean(connectionState?.features?.audioTranscription)}
            canViewTranscription={Boolean(connectionState?.features?.audioTranscriptionView)}
            initialDraft={pendingShareDraft}
            onConsumeInitialDraft={consumePendingShareDraft}
            onAssignConversation={handleAssignConversation}
            onEditMessage={handleEditMessage}
            onDeleteMessage={handleDeleteMessage}
            onTranscribeMessage={handleTranscribeMessage}
            onLoadTeamTags={listTeamLeadTags}
            onAddLeadTag={handleAddLeadTag}
            onRemoveLeadTag={handleRemoveLeadTag}
          />
        </div>
      </div>
      )}

      <NewConversationModal
        open={isNewConversationOpen}
        onOpenChange={setIsNewConversationOpen}
        searchLeads={searchLeads}
        onStartConversation={handleStartConversation}
      />

      <LinkLeadModal
        open={isLinkLeadOpen}
        onOpenChange={setIsLinkLeadOpen}
        linkedLeadIds={selectedConversation?.leads.map((lead) => lead.id) ?? []}
        searchLeads={searchLeads}
        onSelectLead={handleLinkLead}
        onCreateNewLead={() => {
          setIsLinkLeadOpen(false)
          setIsCreateLeadOpen(true)
        }}
      />
      <CreateLeadFromConversationDialog
        open={isCreateLeadOpen}
        onOpenChange={setIsCreateLeadOpen}
        defaultName={selectedConversation?.contactName ?? selectedConversation?.contactPhone ?? ""}
        defaultPhone={selectedConversation?.contactPhone ?? ""}
        onSubmit={handleCreateLeadAndLink}
        isSubmitting={isCreatingLead}
      />

      <LeadDialog
        open={leadDialogOpen}
        setOpen={setLeadDialogOpen}
        lead={selectedLead}
        user={user}
        userLoading={userLoading || isLoadingLead}
        refreshLeads={handleRefreshOpenLead}
        finalizeContract={noopFinalizeContract}
      />
    </div>
  )
}
