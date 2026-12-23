"use client"

import * as React from "react"
import { ChevronsUpDown } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/reui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/reui/popover"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/reui/sidebar"
import { cn } from "@/lib/utils"
import { useSupportAccountSearch } from "@/lib/team/useSupportAccountSearch"

type TeamSwitcherTeam = {
  id: string
  name: string
  accountName?: string
  isOwnAccount?: boolean
  isAccessible?: boolean
  isAssociateAccount?: boolean
  isPending?: boolean
  isSupportAccess?: boolean
}

type SupportSearchConfig = {
  supabaseId: string
  onEnterTeam: (teamId: string) => void
}

export function TeamSwitcher({
  teams,
  activeTeamId,
  onChange,
  variant = "default",
  inline = false,
  supportSearch,
}: {
  teams: TeamSwitcherTeam[]
  activeTeamId: string | null
  onChange: (teamId: string) => void
  variant?: "default" | "compact"
  inline?: boolean
  /** Manager do backoffice: busca contas de clientes e entra nelas como suporte. */
  supportSearch?: SupportSearchConfig
}) {
  const { isMobile } = useSidebar()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const support = useSupportAccountSearch({
    enabled: Boolean(supportSearch) && open,
    supabaseId: supportSearch?.supabaseId ?? null,
    query,
  })

  const activeTeam = React.useMemo(
    () => teams.find((team) => team.id === activeTeamId) || teams.find((team) => !team.isPending),
    [teams, activeTeamId]
  )

  const filteredTeams = React.useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()

    if (!normalizedQuery) {
      return teams
    }

    return teams.filter((team) => {
      const accountName = team.accountName?.toLocaleLowerCase() ?? ""
      return (
        team.name.toLocaleLowerCase().includes(normalizedQuery) ||
        accountName.includes(normalizedQuery)
      )
    })
  }, [teams, query])

  const groupedTeams = React.useMemo(() => {
    const groups = new Map<string, TeamSwitcherTeam[]>()

    for (const team of filteredTeams) {
      const label = team.isOwnAccount
        ? "Minha conta"
        : team.isAssociateAccount
          ? "Associados"
          : team.accountName || "Outras contas"
      const current = groups.get(label) ?? []
      current.push(team)
      groups.set(label, current)
    }

    return [...groups.entries()]
  }, [filteredTeams])

  React.useEffect(() => {
    if (!open) {
      return
    }

    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus()
    })

    return () => window.cancelAnimationFrame(frame)
  }, [open])

  // Manager do backoffice sem time próprio ainda vê o seletor, só para buscar contas.
  if (!activeTeam && !supportSearch) {
    return null
  }
  const activeName = activeTeam?.name ?? "Escolher conta de cliente"

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)

    if (!nextOpen) {
      setQuery("")
    }
  }

  const handleSelectTeam = (team: TeamSwitcherTeam) => {
    if (team.isPending) {
      return
    }
    onChange(team.id)
    setOpen(false)
    setQuery("")
  }

  const handleEnterSupportTeam = (teamId: string) => {
    if (teamId === activeTeamId) {
      setOpen(false)
      setQuery("")
      return
    }
    supportSearch?.onEnterTeam(teamId)
    setOpen(false)
    setQuery("")
  }

  const trigger =
    variant === "compact" ? (
      <SidebarMenuButton
        type="button"
        tooltip={`Time ativo: ${activeName}`}
        className="text-xs font-medium text-sidebar-foreground data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
      >
        <ChevronsUpDown className="size-4 shrink-0" />
        <span className="max-w-[140px] truncate">{activeName}</span>
        {activeTeam?.isSupportAccess ? (
          <Badge variant="outline" className="shrink-0">
            Suporte
          </Badge>
        ) : null}
      </SidebarMenuButton>
    ) : (
      <SidebarMenuButton
        size="lg"
        tooltip={activeName}
        className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
      >
        <div className="bg-sidebar-primary text-sidebar-primary-foreground flex aspect-square size-8 cursor-pointer items-center justify-center rounded-lg text-xs font-semibold">
          {activeName.slice(0, 2).toUpperCase()}
        </div>
        <div className="grid min-w-0 flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:sr-only">
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <span className="truncate">{activeName}</span>
            {activeTeam?.isSupportAccess ? (
              <Badge variant="outline" className="shrink-0">
                Suporte
              </Badge>
            ) : null}
          </span>
          <span className="truncate text-xs">
            {!activeTeam
              ? "Busque pelo nome ou e-mail"
              : activeTeam.isSupportAccess
                ? `Você está na conta de ${activeTeam.accountName ?? "cliente"} como suporte`
                : activeTeam.isOwnAccount
                  ? "Minha conta"
                  : activeTeam.accountName || "Time ativo"}
          </span>
        </div>
        <ChevronsUpDown className="ml-auto group-data-[collapsible=icon]:hidden" />
      </SidebarMenuButton>
    )

  const menu = (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        className="h-[90dvh] max-h-[90dvh] w-[var(--radix-popover-trigger-width)] min-w-56 max-w-[calc(100vw-1rem)] rounded-lg p-0"
        align="start"
        side={isMobile ? "bottom" : "right"}
        sideOffset={4}
      >
        <Command shouldFilter={false} className="flex h-full flex-col rounded-lg">
          <div className="px-2 pt-2">
            <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Times</p>
          </div>
          <CommandInput
            ref={inputRef}
            value={query}
            onValueChange={setQuery}
            placeholder={supportSearch ? "Pesquisar time ou conta de cliente" : "Pesquisar time ou conta"}
          />
          <CommandList className="max-h-none min-h-0 flex-1 overflow-y-auto">
            {filteredTeams.length === 0 && !support.shouldSearch ? (
              <CommandEmpty>Nenhum time encontrado.</CommandEmpty>
            ) : (
              groupedTeams.map(([groupLabel, groupTeams]) => (
                <CommandGroup key={groupLabel} heading={groupLabel}>
                  {groupTeams.map((team) => {
                    const disabled = team.isPending === true
                    return (
                      <CommandItem
                        key={team.id}
                        value={`${groupLabel}-${team.name}`}
                        onSelect={() => handleSelectTeam(team)}
                        disabled={disabled}
                        className={cn("gap-2 p-2", disabled && "opacity-60")}
                      >
                        <div className="flex size-6 items-center justify-center rounded-md border text-xs font-semibold">
                          {team.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate">{team.name}</span>
                          {team.isAssociateAccount ? (
                            <Badge
                              variant="outline"
                              className="mt-1 w-fit border-precision-border-soft bg-precision-indigo/10 text-precision-indigo"
                            >
                              Associado
                            </Badge>
                          ) : null}
                          {disabled ? (
                            <Badge variant="outline" className="mt-1 w-fit">
                              Acesso pausado
                            </Badge>
                          ) : null}
                        </div>
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
              ))
            )}
            {supportSearch && support.shouldSearch ? (
              <CommandGroup heading="Contas de clientes">
                {support.isSearching ? (
                  <p className="px-2 py-3 text-xs text-muted-foreground" aria-busy="true">
                    Buscando contas...
                  </p>
                ) : support.hasError ? (
                  <p className="px-2 py-3 text-xs text-destructive" role="alert">
                    Não foi possível buscar as contas.
                  </p>
                ) : support.results.length === 0 ? (
                  <p className="px-2 py-3 text-xs text-muted-foreground">Nenhuma conta encontrada.</p>
                ) : (
                  support.results.flatMap((account) =>
                    account.teams.map((team) => (
                      <CommandItem
                        key={team.id}
                        value={`support-${account.masterId}-${team.id}`}
                        onSelect={() => handleEnterSupportTeam(team.id)}
                        className="min-h-11 gap-2 p-2"
                      >
                        <div className="flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold">
                          {team.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate">{team.name}</span>
                          <span className="truncate text-xs text-muted-foreground">
                            {account.masterName ?? account.masterEmail}
                          </span>
                        </div>
                      </CommandItem>
                    ))
                  )
                )}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )

  if (inline) {
    return menu
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>{menu}</SidebarMenuItem>
    </SidebarMenu>
  )
}
