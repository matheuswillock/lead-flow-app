"use client"

// Usa a paginação do RE UI, que não é compatível com o React Compiler (ver data-grid.tsx).
"use no memo"

import { useMemo, useState } from "react"
import type { DirectoryUser, TeamDirectory } from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { queryToUserFilters, userFiltersToQuery } from "../utils/directoryFilterQuery"
import { countFilters, filterUsers, NO_FILTERS, resolveSituation, type UserFilters } from "../utils/directoryUsers"
import { buildUserFilterFields } from "./directoryFilterFields"
import { DirectoryToolbar } from "./DirectoryToolbar"
import { NoResults } from "./NoResults"
import { usePagedUsers } from "./usePagedUsers"
import { UsersList } from "./UsersList"
import { UsersPagination } from "./UsersPagination"
import { UsersTable } from "./UsersTable"

export function UsersTab({ directory, onEdit }: { directory: TeamDirectory; onEdit: (user: DirectoryUser) => void }) {
  const { accessByUserId, reload } = useTeamDirectory()
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<UserFilters>(NO_FILTERS)
  const users = useMemo(
    () =>
      filterUsers({
        users: directory.users,
        search,
        filters,
        situationOf: (user) => resolveSituation(accessByUserId.get(user.id)),
      }),
    [accessByUserId, directory.users, filters, search]
  )
  const { table, pageUsers, resetPage } = usePagedUsers(users)
  const changeSearch = (value: string) => {
    setSearch(value)
    resetPage()
  }
  const changeFilters = (next: UserFilters) => {
    setFilters(next)
    resetPage()
  }

  return (
    <div className="flex flex-col gap-4">
      <DirectoryToolbar
        search={{ label: "Buscar usuário", placeholder: "Nome, e-mail ou telefone", value: search, onChange: changeSearch }}
        filters={filters}
        hasFilters={countFilters(filters) > 0}
        toQuery={userFiltersToQuery}
        fromQuery={queryToUserFilters}
        buildFields={(activeKeys) => buildUserFilterFields(directory.teams, activeKeys)}
        onFiltersChange={changeFilters}
        onClearFilters={() => changeFilters(NO_FILTERS)}
        onRefresh={reload}
      />
      <div className="overflow-hidden rounded-xl border bg-card">
        {users.length > 0 ? (
          <>
            <UsersTable users={pageUsers} teams={directory.teams} onEdit={onEdit} />
            <UsersList users={pageUsers} onEdit={onEdit} />
            <UsersPagination table={table} total={users.length} />
          </>
        ) : (
          <NoResults
            title="Nenhum usuário encontrado"
            onClear={() => {
              changeSearch("")
              changeFilters(NO_FILTERS)
            }}
          />
        )}
      </div>
    </div>
  )
}
