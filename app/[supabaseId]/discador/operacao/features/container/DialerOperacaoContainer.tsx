"use client"

import { useParams, useRouter, useSearchParams } from "next/navigation"
import { Radio } from "lucide-react"
import { useTeamContext } from "@/app/context/TeamContext"
import { useUserContext } from "@/app/context/UserContext"
import { Button } from "@/components/reui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import { Skeleton } from "@/components/reui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"
import { DialerAgentsTab } from "../components/DialerAgentsTab"
import { DialerCallsTab } from "../components/DialerCallsTab"
import { DialerCampaignsTab } from "../components/DialerCampaignsTab"
import { DialerListsTab } from "../components/DialerListsTab"
import { DialerLoginTab } from "../components/DialerLoginTab"
import { DialerQualificationsTab } from "../components/DialerQualificationsTab"
import { useDialerOperacaoContext } from "../context/DialerOperacaoContext"

const TABS = [
  { value: "ligacoes", label: "Ligações" },
  { value: "campanhas", label: "Campanhas" },
  { value: "listas", label: "Listas" },
  { value: "qualificacoes", label: "Qualificações" },
  { value: "agentes", label: "Agentes" },
  { value: "login", label: "Login" },
] as const

export function DialerOperacaoContainer() {
  const params = useParams<{ supabaseId: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user } = useUserContext()
  const { activeRole, isTeamMaster } = useTeamContext()
  const canManageCampaigns =
    user?.isMaster === true ||
    isTeamMaster ||
    activeRole === "manager" ||
    activeRole === "backoffice"

  const {
    isLoading,
    isLoadingCalls,
    isMutatingCampaign,
    errorMessage,
    search,
    page,
    pageSize,
    calls,
    campaigns,
    lists,
    qualifications,
    agents,
    loginSnapshots,
    activeRecordingCallId,
    activeRecording,
    loadingRecordingCallId,
    setSearch,
    setPage,
    refreshAll,
    loadRecording,
    clearRecording,
    createCampaign,
    updateCampaign,
  } = useDialerOperacaoContext()

  const requestedTab = searchParams.get("tab")
  const activeTab =
    TABS.some((t) => t.value === requestedTab) && requestedTab ? requestedTab : "ligacoes"

  const basePath = `/${params.supabaseId}/discador/operacao`

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="bg-grid">
        <div className="px-6 py-6 max-w-370 mx-auto w-full flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-2xl font-bold leading-none tracking-tight">
              Operação da discadora
            </h1>
            <p className="text-xs text-muted-foreground mt-1">
              Consulte ligações, campanhas, listas, qualificações, agentes e histórico de jornada.
            </p>
          </div>

          {isLoading ? (
            <div className="flex flex-col gap-4">
              <Skeleton className="h-11 w-80" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : errorMessage ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Radio className="size-5" />
                </EmptyMedia>
                <EmptyTitle>Operação indisponível</EmptyTitle>
                <EmptyDescription>{errorMessage}</EmptyDescription>
              </EmptyHeader>
              <Button type="button" variant="outline" className="min-h-11" onClick={() => void refreshAll()}>
                Tentar novamente
              </Button>
            </Empty>
          ) : (
            <Tabs
              value={activeTab}
              onValueChange={(nextTab) => {
                router.replace(`${basePath}?tab=${encodeURIComponent(nextTab)}`)
              }}
              className="w-full"
            >
              <TabsList className="flex min-h-11 flex-wrap gap-1">
                {TABS.map((tab) => (
                  <TabsTrigger key={tab.value} value={tab.value} className="min-h-10">
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>

              <TabsContent value="ligacoes" className="mt-4">
                <DialerCallsTab
                  calls={calls}
                  isLoadingCalls={isLoadingCalls}
                  search={search}
                  page={page}
                  pageSize={pageSize}
                  activeRecordingCallId={activeRecordingCallId}
                  activeRecording={activeRecording}
                  loadingRecordingCallId={loadingRecordingCallId}
                  onSearchChange={setSearch}
                  onPageChange={setPage}
                  onLoadRecording={loadRecording}
                  onClearRecording={clearRecording}
                />
              </TabsContent>

              <TabsContent value="campanhas" className="mt-4">
                <DialerCampaignsTab
                  campaigns={campaigns}
                  canManageCampaigns={canManageCampaigns}
                  isMutating={isMutatingCampaign}
                  onCreateCampaign={createCampaign}
                  onUpdateCampaign={updateCampaign}
                />
              </TabsContent>

              <TabsContent value="listas" className="mt-4">
                <DialerListsTab lists={lists} />
              </TabsContent>

              <TabsContent value="qualificacoes" className="mt-4">
                <DialerQualificationsTab qualifications={qualifications} />
              </TabsContent>

              <TabsContent value="agentes" className="mt-4">
                <DialerAgentsTab agents={agents} />
              </TabsContent>

              <TabsContent value="login" className="mt-4">
                <DialerLoginTab snapshots={loginSnapshots} />
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </div>
  )
}
