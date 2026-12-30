"use client"

import Link from "next/link"
import { Settings2 } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Empty, EmptyDescription } from "@/components/reui/empty"
import type { DirectoryTeam } from "@/lib/teams/team-directory"
import { plural } from "../utils/directoryFormat"
import { TeamMark } from "./TeamMark"

const CARD = "flex h-full w-full flex-col gap-4 rounded-xl border bg-card p-4 text-left"

function TeamSummary({ team }: { team: DirectoryTeam }) {
  return (
    <>
      <span className="flex items-center gap-3">
        <TeamMark color={team.color} icon={team.icon} />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="font-semibold break-words">{team.name}</span>
          <span className="text-sm text-muted-foreground">{plural(team.memberCount, "membro", "membros")}</span>
        </span>
      </span>
      <span className="mt-auto flex gap-4 border-t pt-3 text-sm text-muted-foreground">
        <span>{team.sdrCount} SDR</span>
        <span>{team.closerCount} Closer</span>
      </span>
    </>
  )
}

type TeamsTabProps = {
  teams: DirectoryTeam[]
  /** Agenda, transferência e demais ajustes continuam na tela própria. */
  settingsPath: string | null
  onEdit: (team: DirectoryTeam) => void
}

export function TeamsTab({ teams, settingsPath, onEdit }: TeamsTabProps) {
  return (
    <div className="flex flex-col gap-4">
      {teams.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {teams.map((team) => (
            <li key={team.id}>
              {team.canEdit ? (
                <button
                  type="button"
                  aria-label={`Editar o time ${team.name}`}
                  className={`${CARD} outline-none transition-colors hover:border-ring focus-visible:ring-2 focus-visible:ring-ring`}
                  onClick={() => onEdit(team)}
                >
                  <TeamSummary team={team} />
                </button>
              ) : (
                <div className={CARD}>
                  <TeamSummary team={team} />
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty className="rounded-xl border bg-card">
          <EmptyDescription>Nenhum time por aqui ainda.</EmptyDescription>
        </Empty>
      )}
      {settingsPath && (
        <Button asChild variant="ghost" className="self-start">
          <Link href={settingsPath}>
            <Settings2 data-icon="inline-start" />
            Configurações dos times
          </Link>
        </Button>
      )}
    </div>
  )
}
