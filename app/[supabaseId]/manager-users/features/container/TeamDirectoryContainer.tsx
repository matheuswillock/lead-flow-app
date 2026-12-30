"use client"

import { useState } from "react"
import { useParams } from "next/navigation"
import { Plus } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/reui/empty"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"
import { cn } from "@/lib/utils"
import type { TeamDirectory } from "@/lib/teams/team-directory"
import { AddUserMenu } from "../components/AddUserMenu"
import { DirectorySkeleton } from "../components/DirectorySkeleton"
import { DirectoryStats } from "../components/DirectoryStats"
import { PendingTab } from "../components/PendingTab"
import { TeamsTab } from "../components/TeamsTab"
import { UsersTab } from "../components/UsersTab"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { DirectoryDialogs, type OpenDialog } from "./DirectoryDialogs"

type DirectoryTab = "usuarios" | "times" | "pendencias"

function describeScope({ accountName, viewer }: TeamDirectory): string {
  if (!viewer.isMaster) return "Gerencie quem acessa o seu time."
  return accountName ? `Gerencie quem acessa a conta de ${accountName}.` : "Gerencie quem acessa a sua conta."
}

function HeaderAction(props: { tab: DirectoryTab; viewer: TeamDirectory["viewer"]; onOpen: (dialog: OpenDialog) => void }) {
  const { tab, viewer, onOpen } = props
  if (tab === "times") {
    if (!viewer.canManageTeams) return null
    return (
      <Button type="button" className="w-full sm:w-auto" onClick={() => onOpen({ kind: "team" })}>
        <Plus data-icon="inline-start" />
        Criar time
      </Button>
    )
  }
  if (!viewer.canManageUsers) return null
  return <AddUserMenu onInvite={() => onOpen({ kind: "invite" })} onCreate={() => onOpen({ kind: "create-user" })} />
}

function DirectoryTabs(props: { directory: TeamDirectory; tab: DirectoryTab; onTabChange: (tab: DirectoryTab) => void; onOpen: (dialog: OpenDialog) => void }) {
  const { directory, tab, onTabChange, onOpen } = props
  const { supabaseId } = useParams<{ supabaseId: string }>()
  const pendingCount = directory.requests.length + directory.payments.length
  const tabs = [
    { value: "usuarios", label: "Usuários", count: directory.users.length },
    { value: "times", label: "Times", count: directory.teams.length },
    { value: "pendencias", label: "Pendências", count: pendingCount },
  ] as const
  return (
    <Tabs value={tab} onValueChange={(value) => onTabChange(value as DirectoryTab)} className="flex flex-col gap-4">
      <TabsList className="grid h-auto w-full grid-cols-[1fr_1fr_1.2fr] gap-1 border bg-card sm:inline-flex sm:w-fit">
        {tabs.map(({ value, label, count }) => (
          <TabsTrigger key={value} value={value} className="min-h-9 gap-1.5 px-1 data-[state=active]:bg-muted data-[state=active]:shadow-none max-lg:min-h-11 sm:gap-2 sm:px-4">
            {label}
            <Badge
              variant={value === "pendencias" && count > 0 ? "default" : "outline"}
              radius="full"
              className={cn("px-1.5 tabular-nums", value !== "pendencias" && "text-muted-foreground")}
            >
              {count}
            </Badge>
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="usuarios" className="mt-0">
        <UsersTab directory={directory} onEdit={(user) => onOpen({ kind: "edit-user", user })} />
      </TabsContent>
      <TabsContent value="times" className="mt-0">
        <TeamsTab
          teams={directory.teams}
          settingsPath={directory.viewer.canManageTeams ? `/${supabaseId}/teams` : null}
          onEdit={(team) => onOpen({ kind: "team", team })}
        />
      </TabsContent>
      <TabsContent value="pendencias" className="mt-0">
        <PendingTab
          directory={directory}
          onReview={(request) => onOpen({ kind: "approve", request })}
          onInvite={() => onOpen({ kind: "invite" })}
          onCancelPayment={(payment) => onOpen({ kind: "cancel-payment", payment })}
        />
      </TabsContent>
    </Tabs>
  )
}

export function TeamDirectoryContainer() {
  const { directory, loadError, reload } = useTeamDirectory()
  const [tab, setTab] = useState<DirectoryTab>("usuarios")
  const [dialog, setDialog] = useState<OpenDialog | null>(null)

  if (!directory && loadError) {
    return (
      <Empty className="min-h-96 p-6">
        <EmptyHeader>
          <EmptyTitle>Não foi possível abrir Usuários e times</EmptyTitle>
          <EmptyDescription>{loadError}</EmptyDescription>
        </EmptyHeader>
        <Button type="button" variant="outline" onClick={reload}>
          Tentar de novo
        </Button>
      </Empty>
    )
  }
  if (!directory) return <DirectorySkeleton />
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6" data-page="usuarios-e-times">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Usuários e times</h1>
          <p className="text-sm text-muted-foreground">{describeScope(directory)}</p>
        </div>
        <HeaderAction tab={tab} viewer={directory.viewer} onOpen={setDialog} />
      </header>
      <DirectoryStats directory={directory} onOpenPending={() => setTab("pendencias")} />
      <DirectoryTabs directory={directory} tab={tab} onTabChange={setTab} onOpen={setDialog} />
      <DirectoryDialogs dialog={dialog} directory={directory} onClose={() => setDialog(null)} />
    </div>
  )
}
