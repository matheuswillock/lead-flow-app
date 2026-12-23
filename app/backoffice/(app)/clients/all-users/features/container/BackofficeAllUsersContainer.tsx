"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertCircle, CalendarRange, Crown, Eye, KeyRound, Link2, Mail, MoreHorizontal, Pencil, Send, Sparkles, X } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"
import { Input } from "@/components/reui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import { Skeleton } from "@/components/reui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import { LeadsFiltersLayout } from "@/app/[supabaseId]/components/leads-filters/LeadsFiltersLayout"
import { LeadsMultiFilter } from "@/app/[supabaseId]/components/leads-filters/LeadsMultiFilter"
import { useTimezone } from "@/app/context/TimezoneContext"
import { formatIntimezone } from "@/lib/dates/formatters"
import { maskPhone } from "@/lib/masks"
import { toast } from "@/components/smoothui/toast"
import { toastUserError } from "@/lib/ui/to-user-toast-message"
import { BackofficeMemberEditDialog } from "@/app/backoffice/(app)/clients/[masterId]/features/components/BackofficeMemberEditDialog"
import type {
  BackofficeClientDetails,
  BackofficeClientTeamMember,
} from "@/app/backoffice/(app)/clients/[masterId]/features/context/BackofficeClientDetailsTypes"
import { BackofficeClientDetailsService } from "@/app/backoffice/(app)/clients/[masterId]/features/services/BackofficeClientDetailsService"
import { useBackofficeAllUsers } from "../context/BackofficeAllUsersContext"
import type {
  BackofficeAllUsersItem,
  BackofficeAllUsersFilters,
  BackofficeAllUsersPlanFilter,
  BackofficeAllUsersRoleFilter,
  BackofficeAllUsersUserTypeFilter,
} from "../context/BackofficeAllUsersTypes"
import { BackofficeAllUsersDetailSheet } from "../components/BackofficeAllUsersDetailSheet"
import { BackofficeAllUsersSchedulesDialog } from "../components/BackofficeAllUsersSchedulesDialog"
import { BackofficeAllUsersEmailDispatchesDialog } from "../components/BackofficeAllUsersEmailDispatchesDialog"
import { BackofficeProfileUserTypeDialog } from "../components/BackofficeProfileUserTypeDialog"

const PAGE_SIZE_OPTIONS = [5, 10, 15, 20, 30, 40, 50]

const ROLE_OPTIONS: { value: BackofficeAllUsersRoleFilter | "all"; label: string }[] = [
  { value: "all", label: "Todos os papéis" },
  { value: "master", label: "Master" },
  { value: "manager", label: "Manager" },
  { value: "operator", label: "Operador" },
]

const PLAN_OPTIONS: { value: BackofficeAllUsersPlanFilter | "all"; label: string }[] = [
  { value: "all", label: "Todos os planos" },
  { value: "lifetime", label: "Vitalício" },
  { value: "monthly", label: "Mensal" },
  { value: "trial", label: "Trial" },
  { value: "none", label: "Sem plano ativo" },
]

const USER_TYPE_OPTIONS: { value: BackofficeAllUsersUserTypeFilter | "all"; label: string }[] = [
  { value: "all", label: "Todos os tipos" },
  { value: "common", label: "Comum" },
  { value: "member_pro", label: "Member PRO" },
  { value: "associate", label: "Associado" },
  { value: "guest", label: "Convidado" },
]

function formatDate(value: string, tz: string) {
  return formatIntimezone(new Date(value), "dd/MM/yyyy", tz)
}

function getRoleBadge(role: string, isMaster: boolean) {
  if (isMaster) {
    return (
      <Badge
        variant="outline"
        className="border-semantic-warning-border bg-semantic-warning-surface text-semantic-warning"
      >
        <Crown className="size-3" />
        Master
      </Badge>
    )
  }
  if (role === "manager") {
    return (
      <Badge
        variant="outline"
        className="border-semantic-info-border bg-semantic-info-surface text-semantic-info"
      >
        Manager
      </Badge>
    )
  }
  return <Badge variant="secondary">Operador</Badge>
}

function getUserTypeBadge(userType: BackofficeAllUsersItem["userType"]) {
  if (userType.slug !== "member_pro") return null

  return (
    <Badge variant={userType.isExpired ? "secondary" : "default"} className="uppercase">
      {userType.label}
    </Badge>
  )
}

export function BackofficeAllUsersContainer() {
  const { tz } = useTimezone()
  const clientDetailsService = useMemo(() => new BackofficeClientDetailsService(), [])
  const {
    service,
    items,
    pagination,
    isLoading,
    error,
    canManage,
    filters,
    setFilters,
    fetchUsers,
    setUsersPage,
    setUsersPageSize,
    clearFilters,
    openUserSheet,
    openSchedulesDialog,
    openEmailDispatchesDialog,
  } = useBackofficeAllUsers()

  const [localFilters, setLocalFilters] = useState<BackofficeAllUsersFilters>(filters)
  const [selectedMember, setSelectedMember] = useState<BackofficeClientTeamMember | null>(null)
  const [selectedMemberTeamId, setSelectedMemberTeamId] = useState<string | null>(null)
  const [selectedDetails, setSelectedDetails] = useState<BackofficeClientDetails | null>(null)
  const [memberEditOpen, setMemberEditOpen] = useState(false)
  const [userTypeDialogItem, setUserTypeDialogItem] = useState<BackofficeAllUsersItem | null>(null)
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null)
  const [accessActionKey, setAccessActionKey] = useState<string | null>(null)
  const [manualCopyInviteLink, setManualCopyInviteLink] = useState<string | null>(null)

  useEffect(() => {
    setLocalFilters(filters)
  }, [filters])

  useEffect(() => {
    const nextQuery = localFilters.query.trim()
    const currentQuery = filters.query.trim()
    if (nextQuery === currentQuery) return

    const debounceId = window.setTimeout(() => {
      const updated = { ...localFilters, query: localFilters.query }
      void fetchUsers({ filters: updated, page: 1 })
    }, 300)

    return () => window.clearTimeout(debounceId)
  }, [fetchUsers, filters.query, localFilters])

  const roleCounts = useMemo(() => {
    return items.reduce(
      (acc, item) => {
        if (item.isMaster) acc.master += 1
        else if (item.role === "manager") acc.manager += 1
        else if (item.role === "operator") acc.operator += 1
        return acc
      },
      { master: 0, manager: 0, operator: 0 }
    )
  }, [items])

  const isFiltered = useMemo(() => {
    return (
      localFilters.query.trim().length > 0 ||
      localFilters.role !== "all" ||
      localFilters.plan !== "all" ||
      localFilters.userType !== "all"
    )
  }, [localFilters.plan, localFilters.query, localFilters.role, localFilters.userType])

  function handleQueryChange(value: string) {
    setLocalFilters((prev) => ({ ...prev, query: value }))
  }

  function handleRoleChange(values: string[]) {
    const selected = values[values.length - 1]
    const next = (selected ?? "all") as BackofficeAllUsersRoleFilter | "all"
    const updated = { ...localFilters, role: next }
    setLocalFilters(updated)
    setFilters(updated)
    void fetchUsers({ filters: updated, page: 1 })
  }

  function handlePlanChange(values: string[]) {
    const selected = values[values.length - 1]
    const next = (selected ?? "all") as BackofficeAllUsersPlanFilter | "all"
    const updated = { ...localFilters, plan: next }
    setLocalFilters(updated)
    setFilters(updated)
    void fetchUsers({ filters: updated, page: 1 })
  }

  function handleUserTypeChange(values: string[]) {
    const selected = values[values.length - 1]
    const next = (selected ?? "all") as BackofficeAllUsersUserTypeFilter | "all"
    const updated = { ...localFilters, userType: next }
    setLocalFilters(updated)
    setFilters(updated)
    void fetchUsers({ filters: updated, page: 1 })
  }

  async function handleClear() {
    const cleared: BackofficeAllUsersFilters = {
      query: "",
      role: "all",
      plan: "all",
      userType: "all",
    }
    setLocalFilters(cleared)
    await clearFilters()
  }

  async function handleUserTypeDialogSuccess() {
    setUserTypeDialogItem(null)
    await fetchUsers({
      page: pagination.page,
      pageSize: pagination.pageSize,
      filters,
    })
  }

  function buildFallbackMember(item: BackofficeAllUsersItem): BackofficeClientTeamMember {
    return {
      id: item.id,
      teamMemberId: "",
      fullName: item.fullName,
      email: item.email,
      phone: item.phone,
      addedAt: item.createdAt,
      role: item.isMaster ? "master" : item.role,
      googleCalendarConnected: item.googleCalendarConnected,
      googleEmail: null,
      functions: [],
      isMaster: item.isMaster,
      // Fallback usado só quando o usuário não tem vínculo de time; a conta
      // resolvida por `getMasterId` é a dele mesmo quando ele é master.
      isAccountMaster: item.isMaster,
      canCreateAccountUsers: false,
      canManageAccountTeams: false,
      canTransferAccountLeads: false,
      canViewAllTeams: false,
      accessStatus: item.accessStatus,
      hasCompletedFirstAccess: item.hasCompletedFirstAccess,
      lastSignInAt: item.lastSignInAt,
    }
  }

  function getMasterId(item: BackofficeAllUsersItem) {
    if (item.isMaster) return item.id
    return item.master?.id ?? null
  }

  async function resolveMemberContext(
    item: BackofficeAllUsersItem,
    options?: { loadDetails?: boolean }
  ) {
    if (actionLoadingId) return null

    setActionLoadingId(item.id)
    try {
      const fallbackMember = buildFallbackMember(item)
      let details: BackofficeClientDetails | null = null
      let member: BackofficeClientTeamMember = fallbackMember
      let memberTeamId: string | null = null

      if (options?.loadDetails) {
        const masterId = getMasterId(item)
        if (!masterId) {
          toast.info("Usuário sem cliente vinculado no momento. Edição/deleção disponível com dados básicos.")
        } else {
          try {
            details = await clientDetailsService.getByMasterId(masterId, {
              page: 1,
              pageSize: 100,
            })
            for (const team of details.teams) {
              const foundMember = team.members.find((teamMember) => teamMember.id === item.id)
              if (foundMember) {
                member = foundMember
                memberTeamId = team.id
                break
              }
            }
            if (!memberTeamId && details.allTeams.length > 0) {
              member = fallbackMember
            } else if (!memberTeamId) {
              toast.info("Usuário sem vínculo de time no cliente. Edição/deleção disponível com dados básicos.")
            }
          } catch (err) {
            console.error("[BackofficeAllUsersContainer][resolveMemberContext]", err)
            toast.error("Falha ao carregar contexto do cliente. Você ainda pode editar e deletar este usuário.")
          }
        }
      }

      setSelectedDetails(details)
      setSelectedMember(member)
      setSelectedMemberTeamId(memberTeamId)
      return { details, member, memberTeamId }
    } catch (err) {
      toastUserError(err)
      return null
    } finally {
      setActionLoadingId(null)
    }
  }

  async function handleOpenEdit(item: BackofficeAllUsersItem) {
    const result = await resolveMemberContext(item, { loadDetails: true })
    if (!result) return
    setMemberEditOpen(true)
  }

  async function handleMemberEditSuccess() {
    await handleActionSuccess()
    if (!selectedDetails || !selectedMember) return
    try {
      const details = await clientDetailsService.getByMasterId(selectedDetails.id, {
        page: 1,
        pageSize: 100,
      })
      setSelectedDetails(details)
      for (const team of details.teams) {
        const foundMember = team.members.find((teamMember) => teamMember.id === selectedMember.id)
        if (foundMember) {
          setSelectedMember(foundMember)
          setSelectedMemberTeamId(team.id)
          break
        }
      }
    } catch (err) {
      console.error("[BackofficeAllUsersContainer][handleMemberEditSuccess]", err)
    }
  }

  async function handleActionSuccess() {
    await fetchUsers({
      page: pagination.page,
      pageSize: pagination.pageSize,
      filters,
    })
  }

  async function handleSendAccessEmail(
    item: BackofficeAllUsersItem,
    mode: "invite" | "reset_password"
  ) {
    if (accessActionKey) return

    const accountMasterId = getMasterId(item)
    if (!accountMasterId) {
      toast.error("Usuário sem cliente vinculado para enviar o acesso.")
      return
    }

    const key = `${item.id}:${mode}`
    setAccessActionKey(key)
    const toastId = toast.loading(
      mode === "invite" ? "Reenviando convite..." : "Enviando reset de senha..."
    )

    try {
      const result = await service.sendAccessEmail({
        memberId: item.id,
        accountMasterId,
        mode,
      })
      toast.success(
        mode === "invite"
          ? `Convite reenviado para ${result.email}.`
          : `Reset de senha enviado para ${result.email}.`,
        { id: toastId }
      )
    } catch (error) {
      console.error("[BackofficeAllUsersContainer][handleSendAccessEmail]", error)
      toastUserError(error, {
        id: toastId,
      })
    } finally {
      setAccessActionKey(null)
    }
  }

  /** Link de convite é credencial de uso único: nunca vai para console, só clipboard ou campo manual. */
  async function handleCopyInviteLink(item: BackofficeAllUsersItem) {
    if (accessActionKey) return

    const accountMasterId = getMasterId(item)
    if (!accountMasterId) {
      toast.error("Usuário sem cliente vinculado para gerar o link.")
      return
    }

    setAccessActionKey(`${item.id}:copy_link`)
    const toastId = toast.loading("Gerando link de convite...")

    try {
      const result = await service.generateInviteLink({
        memberId: item.id,
        accountMasterId,
      })
      try {
        await navigator.clipboard.writeText(result.actionLink)
        toast.success("Link de convite copiado para a área de transferência.", { id: toastId })
      } catch {
        toast.dismiss(toastId)
        setManualCopyInviteLink(result.actionLink)
      }
    } catch (error) {
      console.error("[BackofficeAllUsersContainer][handleCopyInviteLink]", error)
      toastUserError(error, { id: toastId })
    } finally {
      setAccessActionKey(null)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Todos os usuários</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-normal">
            {pagination.totalItems} no total
          </Badge>
          <Badge variant="outline" className="font-normal">
            {roleCounts.master} master · {roleCounts.manager} manager · {roleCounts.operator}{" "}
            operador
          </Badge>
        </div>
      </div>

      <LeadsFiltersLayout>
        <Input
          placeholder="Buscar por nome, e-mail ou telefone"
          value={localFilters.query}
          onChange={(event) => handleQueryChange(event.target.value)}
          className="h-8 w-65 lg:w-90"
        />
        <LeadsMultiFilter
          title="Papel"
          options={ROLE_OPTIONS.filter((option) => option.value !== "all")}
          selectedValues={localFilters.role === "all" ? [] : [localFilters.role]}
          onChange={handleRoleChange}
        />
        <LeadsMultiFilter
          title="Plano"
          options={PLAN_OPTIONS.filter((option) => option.value !== "all")}
          selectedValues={localFilters.plan === "all" ? [] : [localFilters.plan]}
          onChange={handlePlanChange}
        />
        <LeadsMultiFilter
          title="Tipo"
          options={USER_TYPE_OPTIONS.filter((option) => option.value !== "all")}
          selectedValues={localFilters.userType === "all" ? [] : [localFilters.userType]}
          onChange={handleUserTypeChange}
        />
        {isFiltered ? (
          <Button
            size="sm"
            variant="ghost"
            className="h-8 px-2 lg:px-3"
            onClick={() => void handleClear()}
            disabled={isLoading}
          >
            Limpar
            <X data-icon="inline-end" />
          </Button>
        ) : null}
      </LeadsFiltersLayout>

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive flex items-center justify-between">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            {error}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void fetchUsers({ page: pagination.page })}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      <div className="rounded-md border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>E-mail</TableHead>
              <TableHead>Telefone</TableHead>
              <TableHead>Papel</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Funções</TableHead>
              <TableHead>Master vinculado</TableHead>
              <TableHead>Plano do master</TableHead>
              <TableHead>Criado em</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 6 }).map((_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={9}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center text-muted-foreground py-10">
                  Nenhum usuário encontrado com os filtros aplicados.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <span>{item.fullName || "Sem nome"}</span>
                      {item.isBanned ? <Badge variant="destructive">Banido</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell>{item.email}</TableCell>
                  <TableCell>{maskPhone(item.phone ?? "") || "—"}</TableCell>
                  <TableCell>{getRoleBadge(item.role, item.isMaster)}</TableCell>
                  <TableCell>{getUserTypeBadge(item.userType)}</TableCell>
                  <TableCell>
                    {item.functions && item.functions.length > 0
                      ? item.functions.map((func) => func.label || func.name).join(", ")
                      : "—"}
                  </TableCell>
                  <TableCell>
                    {item.isMaster ? "—" : item.master?.fullName || item.master?.id || "—"}
                  </TableCell>
                  <TableCell>{item.master ? item.master.plan.label : "—"}</TableCell>
                  <TableCell>{formatDate(item.createdAt, tz)}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={actionLoadingId === item.id || accessActionKey !== null}
                        >
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => void openUserSheet(item.id)}>
                          <Eye />
                          Visualizar
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            openSchedulesDialog({
                              id: item.id,
                              fullName: item.fullName,
                              email: item.email,
                            })
                          }
                        >
                          <CalendarRange />
                          Ver agendamentos
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            openEmailDispatchesDialog({
                              id: item.id,
                              fullName: item.fullName,
                              email: item.email,
                            })
                          }
                        >
                          <Send />
                          Ver e-mails disparados
                        </DropdownMenuItem>
                        {canManage && (
                          <DropdownMenuItem onClick={() => void handleOpenEdit(item)}>
                            <Pencil />
                            Editar
                          </DropdownMenuItem>
                        )}
                        {canManage && item.accessStatus === "pending_first_access" ? (
                          <DropdownMenuItem onClick={() => void handleSendAccessEmail(item, "invite")}>
                            <Mail />
                            Reenviar convite
                          </DropdownMenuItem>
                        ) : null}
                        {canManage && item.accessStatus === "pending_first_access" ? (
                          <DropdownMenuItem onClick={() => void handleCopyInviteLink(item)}>
                            <Link2 />
                            Copiar link do convite
                          </DropdownMenuItem>
                        ) : null}
                        {canManage && item.accessStatus === "active" ? (
                          <DropdownMenuItem onClick={() => void handleSendAccessEmail(item, "reset_password")}>
                            <KeyRound />
                            Enviar reset de senha
                          </DropdownMenuItem>
                        ) : null}
                        {canManage && item.isMaster ? (
                          <DropdownMenuItem onClick={() => setUserTypeDialogItem(item)}>
                            <Sparkles />
                            Gerenciar tipo de usuário
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <div className="flex flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Resultados por página</span>
            <Select
              value={String(pagination.pageSize)}
              onValueChange={(value) => {
                const nextPageSize = Number.parseInt(value, 10)
                if (Number.isFinite(nextPageSize)) {
                  void setUsersPageSize(nextPageSize)
                }
              }}
              disabled={isLoading}
            >
              <SelectTrigger className="w-23">
                <SelectValue placeholder="10" />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZE_OPTIONS.map((option) => (
                  <SelectItem key={option} value={String(option)}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void setUsersPage(pagination.page - 1)}
              disabled={!pagination.hasPreviousPage || isLoading}
            >
              Anterior
            </Button>
            <span className="text-xs text-muted-foreground">
              Página {pagination.page} de {pagination.totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void setUsersPage(pagination.page + 1)}
              disabled={!pagination.hasNextPage || isLoading}
            >
              Próxima
            </Button>
          </div>
        </div>
      </div>

      <BackofficeAllUsersDetailSheet />
      <BackofficeAllUsersSchedulesDialog />
      <BackofficeAllUsersEmailDispatchesDialog />
      <BackofficeMemberEditDialog
        open={memberEditOpen}
        onOpenChange={setMemberEditOpen}
        member={selectedMember}
        teamId={selectedMemberTeamId}
        details={selectedDetails}
        service={clientDetailsService}
        canManage={canManage}
        onSuccess={() => void handleMemberEditSuccess()}
      />
      <BackofficeProfileUserTypeDialog
        open={userTypeDialogItem !== null}
        onOpenChange={(open) => {
          if (!open) setUserTypeDialogItem(null)
        }}
        item={userTypeDialogItem}
        onSuccess={() => void handleUserTypeDialogSuccess()}
      />
      <Dialog
        open={manualCopyInviteLink !== null}
        onOpenChange={(open) => {
          if (!open) setManualCopyInviteLink(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Copie o link do convite</DialogTitle>
            <DialogDescription>
              Não foi possível copiar automaticamente. O link é de uso único e expira em 24 horas.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Link do convite"
            readOnly
            value={manualCopyInviteLink ?? ""}
            onFocus={(event) => event.currentTarget.select()}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
