"use client"

import { Skeleton } from "@/components/reui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/reui/table"
import { cn } from "@/lib/utils"
import type { DirectoryTeam, DirectoryUser } from "@/lib/teams/team-directory"
import { PERMISSION_LABELS } from "../utils/accessLabels"
import { unique } from "../utils/directoryUsers"
import { AccessBadges, PersonAvatar, SituationLabel } from "./UserBadges"
import { useUserAccess } from "./useUserAccess"

type UsersTableProps = {
  users: DirectoryUser[]
  teams: DirectoryTeam[]
  onEdit: (user: DirectoryUser) => void
}

const COLUMNS = ["Times", "Acesso", "Permissões", "Situação"]

function describeTeams(user: DirectoryUser, teams: DirectoryTeam[]): string {
  if (user.isMaster) return "Todos"
  const names = teams.filter((team) => user.memberships.some(({ teamId }) => teamId === team.id)).map((team) => team.name)
  return names.join(", ") || "—"
}

function PermissionsCell({ user }: { user: DirectoryUser }) {
  if (user.isMaster) return <span className="text-muted-foreground">Todas</span>
  const labels = unique(user.memberships.flatMap((membership) => membership.permissions)).map(
    (permission) => PERMISSION_LABELS[permission].label
  )
  if (labels.length === 0) return <span className="text-muted-foreground">—</span>
  if (labels.length === 1) return labels[0]
  return <span title={labels.join(", ")}>{labels.length} permissões</span>
}

function UserRow({ user, teams, onEdit }: Pick<UsersTableProps, "teams" | "onEdit"> & { user: DirectoryUser }) {
  const { situation, lastAccess } = useUserAccess()(user)
  return (
    <TableRow className={cn(user.isLocked ? "hover:bg-transparent" : "cursor-pointer")} onClick={() => !user.isLocked && onEdit(user)}>
      <TableCell className="py-3 pl-4">
        <div className="flex items-center gap-3">
          <PersonAvatar name={user.name} imageUrl={user.avatarUrl} />
          <div className="flex min-w-0 flex-col gap-0.5">
            {user.isLocked ? (
              <span className="font-medium">
                {user.name}
                {user.isSelf && <span className="font-normal text-muted-foreground"> (você)</span>}
              </span>
            ) : (
              <button
                type="button"
                aria-label={`Editar ${user.name}`}
                className="w-fit rounded-sm text-left font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                onClick={(event) => {
                  event.stopPropagation()
                  onEdit(user)
                }}
              >
                {user.name}
              </button>
            )}
            <span className="text-muted-foreground [overflow-wrap:anywhere]">{user.email}</span>
          </div>
        </div>
      </TableCell>
      <TableCell className="py-3">{describeTeams(user, teams)}</TableCell>
      <TableCell className="py-3">
        <div className="flex flex-wrap gap-1.5">
          <AccessBadges user={user} />
        </div>
      </TableCell>
      <TableCell className="py-3">
        <PermissionsCell user={user} />
      </TableCell>
      <TableCell className="py-3 whitespace-nowrap">
        <SituationLabel situation={situation} />
      </TableCell>
      <TableCell className="py-3 pr-4 whitespace-nowrap text-muted-foreground">
        {lastAccess === null ? <Skeleton className="h-4 w-20" /> : (lastAccess ?? "—")}
      </TableCell>
    </TableRow>
  )
}

/** A partir de `lg`. Abaixo disso a mesma lista vira cartões. */
export function UsersTable({ users, teams, onEdit }: UsersTableProps) {
  return (
    <div className="hidden lg:block">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col" className="pl-4">
              Usuário
            </TableHead>
            {COLUMNS.map((label) => (
              <TableHead key={label} scope="col">
                {label}
              </TableHead>
            ))}
            <TableHead scope="col" className="pr-4 whitespace-nowrap">
              Último acesso
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => (
            <UserRow key={user.id} user={user} teams={teams} onEdit={onEdit} />
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
