"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"
import { Plus } from "lucide-react"
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/reui/empty"
import { Tabs, TabsContent } from "@/components/reui/tabs"
import { cn } from "@/lib/utils"
import type { TeamDirectory } from "@/lib/teams/team-directory"
import { AddUserMenu } from "../components/AddUserMenu"
import { DirectorySkeleton } from "../components/DirectorySkeleton"
import { DirectoryStats } from "../components/DirectoryStats"
import { PendingTab } from "../components/PendingTab"
import { TeamsTab, useTeamCards } from "../components/TeamsTab"
import { UnderlineTabsList, UnderlineTabsTrigger } from "../components/UnderlineTabs"
import { UsersTab } from "../components/UsersTab"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { DirectoryDialogs, EditTeam, type OpenDialog } from "./DirectoryDialogs"

const TABS = ["usuarios", "times", "pendencias"] as const
type DirectoryTab = (typeof TABS)[number]

function describeScope({ accountName, viewer }: TeamDirectory): string {
  if (!viewer.isMaster) return "Gerencie quem acessa o seu time."
  return accountName ? `Gerencie quem acessa a conta de ${accountName}.` : "Gerencie quem acessa a sua conta."
}

type HeaderActionProps = { tab: DirectoryTab; viewer: TeamDirectory["viewer"]; onOpen: (dialog: OpenDialog) => void }

function HeaderAction({ tab, viewer, onOpen }: HeaderActionProps) {
  if (tab === "times") {
    if (!viewer.canManageTeams) return null
    return (
      <ReadOnlyActionGuard>
        <Button type="button" className="w-full sm:w-auto" onClick={() => onOpen({ kind: "create-team" })}>
          <Plus data-icon="inline-start" />
          Criar time
        </Button>
      </ReadOnlyActionGuard>
    )
  }
  if (!viewer.canManageUsers) return null
  return <AddUserMenu onInvite={() => onOpen({ kind: "invite" })} onCreate={() => onOpen({ kind: "create-user" })} />
}

type DirectoryTabsProps = {
  directory: TeamDirectory
  tab: DirectoryTab
  onTabChange: (tab: DirectoryTab) => void
  onOpen: (dialog: OpenDialog) => void
}

function DirectoryTabs({ directory, tab, onTabChange, onOpen }: DirectoryTabsProps) {
  const teamCount = useTeamCards(directory).length
  const tabs = [
    { value: "usuarios", label: "Usuários", count: directory.users.length },
    { value: "times", label: "Times", count: teamCount },
    { value: "pendencias", label: "Pendências", count: directory.requests.length + directory.payments.length },
  ] as const
  return (
    <Tabs value={tab} onValueChange={(value) => onTabChange(value as DirectoryTab)} className="flex flex-col gap-4">
      <UnderlineTabsList aria-label="Usuários e times">
        {tabs.map(({ value, label, count }) => {
          const needsAttention = value === "pendencias" && count > 0
          return (
            <UnderlineTabsTrigger key={value} value={value}>
              {label}
              <Badge
                variant={needsAttention ? "default" : "outline"}
                radius="full"
                className={cn("px-1.5 tabular-nums", !needsAttention && "text-muted-foreground")}
              >
                {count}
              </Badge>
            </UnderlineTabsTrigger>
          )
        })}
      </UnderlineTabsList>
      <TabsContent value="usuarios" className="mt-0">
        <UsersTab directory={directory} onEdit={(user) => onOpen({ kind: "edit-user", user })} />
      </TabsContent>
      <TabsContent value="times" className="mt-0">
        <TeamsTab
          directory={directory}
          onEdit={(card) => onOpen({ kind: "edit-team", teamId: card.id })}
          onCreate={() => onOpen({ kind: "create-team" })}
        />
      </TabsContent>
      <TabsContent value="pendencias" className="mt-0">
        <PendingTab
          directory={directory}
          onReview={(request) => onOpen({ kind: "approve", request })}
          onCreateUser={() => onOpen({ kind: "create-user" })}
          onCancelPayment={(payment) => onOpen({ kind: "cancel-payment", payment })}
        />
      </TabsContent>
    </Tabs>
  )
}

function PageFrame({ scope, action, children }: { scope: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6" data-page="usuarios-e-times">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Usuários e times</h1>
          <p className="text-sm text-muted-foreground">{scope}</p>
        </div>
        {action}
      </header>
      {children}
    </div>
  )
}

/** Quem só participa de times continua podendo trocar o time em uso e abrir o que o nível dele permite. */
function MemberTeams() {
  const [teamId, setTeamId] = useState<string | null>(null)
  return (
    <PageFrame scope="Escolha o time em que você quer trabalhar.">
      <TeamsTab directory={null} onEdit={(card) => setTeamId(card.id)} onCreate={() => undefined} />
      {teamId && <EditTeam teamId={teamId} directory={null} onClose={() => setTeamId(null)} />}
    </PageFrame>
  )
}

export function TeamDirectoryContainer() {
  const { directory, isMemberOnly, loadError, reload } = useTeamDirectory()
  const requestedTab = useSearchParams().get("aba")
  const [tab, setTab] = useState<DirectoryTab>(() => TABS.find((value) => value === requestedTab) ?? "usuarios")
  const [dialog, setDialog] = useState<OpenDialog | null>(null)

  if (!directory && isMemberOnly) return <MemberTeams />
  if (!directory && loadError) {
    return (
      <Empty className="min-h-96 p-6">
        <EmptyHeader>
          <EmptyTitle>Não foi possível abrir Usuários e times</EmptyTitle>
          <EmptyDescription>{loadError}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button type="button" variant="outline" onClick={reload}>
            Tentar de novo
          </Button>
        </EmptyContent>
      </Empty>
    )
  }
  if (!directory) return <DirectorySkeleton />
  return (
    <PageFrame
      scope={describeScope(directory)}
      action={<HeaderAction tab={tab} viewer={directory.viewer} onOpen={setDialog} />}
    >
      <DirectoryStats directory={directory} onOpenPending={() => setTab("pendencias")} />
      <DirectoryTabs directory={directory} tab={tab} onTabChange={setTab} onOpen={setDialog} />
      <DirectoryDialogs dialog={dialog} directory={directory} onClose={() => setDialog(null)} />
    </PageFrame>
  )
}
