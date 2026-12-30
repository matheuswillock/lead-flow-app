"use client"

import { useState } from "react"
import { Search, X } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Empty, EmptyDescription } from "@/components/reui/empty"
import { Input } from "@/components/reui/input"
import { TEAM_LEVELS, TEAM_PERMISSIONS } from "@/lib/teams/team-access"
import type { DirectoryUser, TeamDirectory } from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { LEVEL_LABELS, PERMISSION_LABELS } from "../utils/accessLabels"
import {
  countFilters,
  filterUsers,
  NO_FILTERS,
  resolveSituation,
  SITUATION_LABELS,
  type UserFilters,
} from "../utils/directoryUsers"
import { MobileFilters, type FilterGroup } from "./UserFilterMenu"
import { UsersList } from "./UsersList"
import { UsersTable } from "./UsersTable"

function buildFilterGroups(teams: TeamDirectory["teams"]): Record<keyof UserFilters, FilterGroup> {
  return {
    teams: { label: "Times", options: teams.map((team) => ({ value: team.id, label: team.name })) },
    levels: {
      label: "Acesso",
      options: [
        { value: "master", label: "Master" },
        ...TEAM_LEVELS.map((level) => ({ value: level, label: LEVEL_LABELS[level].label })),
      ],
    },
    permissions: {
      label: "Permissões",
      options: TEAM_PERMISSIONS.map((permission) => ({ value: permission, label: PERMISSION_LABELS[permission].label })),
    },
    situations: {
      label: "Situação",
      options: Object.entries(SITUATION_LABELS).map(([value, { label }]) => ({ value, label })),
    },
  }
}

export function UsersTab({ directory, onEdit }: { directory: TeamDirectory; onEdit: (user: DirectoryUser) => void }) {
  const { accessByUserId } = useTeamDirectory()
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<UserFilters>(NO_FILTERS)
  const groups = buildFilterGroups(directory.teams)
  const filterCount = countFilters(filters)
  const users = filterUsers({
    users: directory.users,
    search,
    filters,
    situationOf: (user) => resolveSituation(accessByUserId.get(user.id)),
  })
  const toggleFilter = (key: keyof UserFilters, value: string) =>
    setFilters((current) => ({
      ...current,
      [key]: current[key].includes(value) ? current[key].filter((item) => item !== value) : [...current[key], value],
    }))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Buscar usuário"
            placeholder="Nome, e-mail ou telefone"
            className="bg-card pl-9"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <MobileFilters groups={groups} filters={filters} onToggle={toggleFilter} />
        {filterCount > 0 && (
          <Button type="button" variant="ghost" onClick={() => setFilters(NO_FILTERS)}>
            <X data-icon="inline-start" />
            Limpar filtros ({filterCount})
          </Button>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <UsersTable users={users} teams={directory.teams} groups={groups} filters={filters} onToggleFilter={toggleFilter} onEdit={onEdit} />
        <UsersList users={users} onEdit={onEdit} />
        {users.length === 0 && (
          <Empty>
            <EmptyDescription>Nenhum usuário encontrado. Ajuste a busca ou os filtros.</EmptyDescription>
          </Empty>
        )}
      </div>
    </div>
  )
}
