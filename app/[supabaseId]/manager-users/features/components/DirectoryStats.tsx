"use client"

import type { LucideIcon } from "lucide-react"
import { Armchair, UserCheck, Users } from "lucide-react"
import { Skeleton } from "@/components/reui/skeleton"
import type { TeamDirectory } from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"

const CARD = "flex h-full w-full flex-col gap-1 rounded-xl border bg-card p-3 text-left sm:p-5"

type StatProps = { icon: LucideIcon; label: string; value: React.ReactNode; detail: string }

function Stat({ icon: Icon, label, value, detail }: StatProps) {
  return (
    <>
      <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground sm:text-sm">
        {label}
        <Icon aria-hidden className="size-4 max-sm:hidden" />
      </span>
      <span className="mt-auto text-lg font-semibold tabular-nums sm:text-2xl">{value}</span>
      <span className="text-xs text-muted-foreground sm:text-sm">{detail}</span>
    </>
  )
}

export function DirectoryStats({ directory, onOpenPending }: { directory: TeamDirectory; onOpenPending: () => void }) {
  const { accessByUserId, accessState } = useTeamDirectory()
  const { requests, seats, users, viewer } = directory
  const activeCount = users.filter((user) => accessByUserId.get(user.id)?.lastSignInAt).length
  const isAccessKnown = accessState === "ready" || accessByUserId.size > 0
  const activeValue = isAccessKnown ? activeCount : accessState === "loading" ? <Skeleton className="h-8 w-10" /> : "—"
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-4">
      <div className={CARD}>
        <Stat
          icon={Users}
          label="Usuários ativos"
          value={activeValue}
          detail={`de ${users.length} ${viewer.isMaster ? "na conta" : "no seu time"}`}
        />
      </div>
      <button
        type="button"
        onClick={onOpenPending}
        className={`${CARD} outline-none transition-colors hover:border-ring focus-visible:ring-2 focus-visible:ring-ring`}
      >
        <Stat icon={UserCheck} label="Para aprovar" value={requests.length} detail="Recebidos pelo link" />
      </button>
      <div className={CARD}>
        {seats.free === null || seats.total === null ? (
          <Stat
            icon={Armchair}
            label="Vagas livres"
            value={<span className="text-sm sm:text-2xl">Sem limite</span>}
            detail={`${seats.used} em uso no plano`}
          />
        ) : (
          <Stat icon={Armchair} label="Vagas livres" value={seats.free} detail={`${seats.used} de ${seats.total} em uso no plano`} />
        )}
      </div>
    </div>
  )
}
