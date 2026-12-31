"use client"

import { ChevronRight } from "lucide-react"
import type { DirectoryUser } from "@/lib/teams/team-directory"
import { AccessBadges, PersonAvatar, SituationLabel } from "./UserBadges"
import { useUserAccess } from "./useUserAccess"

const ROW = "flex w-full items-start gap-3 p-4 text-left"

function UserSummary({ user }: { user: DirectoryUser }) {
  const { situation } = useUserAccess()(user)
  return (
    <>
      <PersonAvatar name={user.name} imageUrl={user.avatarUrl} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium">
          {user.name}
          {user.isSelf && <span className="font-normal text-muted-foreground"> (você)</span>}
        </span>
        <span className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{user.email}</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <AccessBadges user={user} />
          <SituationLabel situation={situation} />
        </span>
      </span>
    </>
  )
}

export function UsersList({ users, onEdit }: { users: DirectoryUser[]; onEdit: (user: DirectoryUser) => void }) {
  return (
    <ul className="divide-y lg:hidden">
      {users.map((user) => (
        <li key={user.id}>
          {user.isLocked ? (
            <div className={ROW}>
              <UserSummary user={user} />
            </div>
          ) : (
            <button
              type="button"
              className={`${ROW} outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset`}
              onClick={() => onEdit(user)}
            >
              <UserSummary user={user} />
              <ChevronRight className="mt-3 size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}
