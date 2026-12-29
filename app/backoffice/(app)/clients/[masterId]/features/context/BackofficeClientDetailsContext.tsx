"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"
import type { ReactNode } from "react"
import type { IBackofficeClientDetailsService } from "../services/IBackofficeClientDetailsService"
import type {
  BackofficeClientInvoice,
  BackofficeClientInvoiceFilters,
  BackofficeClientInvoicesResult,
  ExternalPaymentInput,
  BackofficeClientDetails,
  BackofficeClientDetailsFilters,
  BackofficeClientPendingAction,
  BackofficeClientAcceptance,
  BackofficePagination,
} from "./BackofficeClientDetailsTypes"
import { useTimezone } from "@/app/context/TimezoneContext"
import { useBackofficeUser } from "@/app/backoffice/context/BackofficeUserContext"

const DEFAULT_FILTERS: BackofficeClientDetailsFilters = {
  query: "",
}

const DEFAULT_TEAMS_PAGINATION: BackofficePagination = {
  page: 1,
  pageSize: 10,
  totalItems: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
}

const DEFAULT_INVOICES_PAGINATION: BackofficePagination = {
  page: 1,
  pageSize: 10,
  totalItems: 0,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
}

const DEFAULT_INVOICE_FILTERS: BackofficeClientInvoiceFilters = {
  status: "all",
  period: "all",
}

const EMPTY_INVOICES_SUMMARY: BackofficeClientInvoicesResult["summary"] = {
  charged: 0,
  upcoming: 0,
  overdue: 0,
  closed: 0,
}

type ClientDetailsSection = "teams" | "invoices" | "pending-actions" | "acceptances" | "emails" | "sent-emails" | "forms"

interface BackofficeClientDetailsContextValue {
  masterId: string
  service: IBackofficeClientDetailsService
  canManage: boolean
  details: BackofficeClientDetails | null
  teams: BackofficeClientDetails["teams"]
  teamsPagination: BackofficePagination
  invoices: BackofficeClientInvoice[]
  invoicesPagination: BackofficePagination
  invoiceFilters: BackofficeClientInvoiceFilters
  invoicesSummary: BackofficeClientInvoicesResult["summary"]
  invoicesIncompleteSources: string[]
  pendingActions: BackofficeClientPendingAction[]
  isLoading: boolean
  isTeamsLoading: boolean
  isInvoicesLoading: boolean
  isPendingActionsLoading: boolean
  isCancelingPendingAction: boolean
  isCancelingInvoice: boolean
  isMarkingInvoicePaidExternally: boolean
  error: string | null
  teamsError: string | null
  invoicesError: string | null
  pendingActionsError: string | null
  activeSection: ClientDetailsSection
  setActiveSection: (section: ClientDetailsSection) => void
  filters: BackofficeClientDetailsFilters
  setFilters: (filters: BackofficeClientDetailsFilters) => void
  fetchDetails: (options?: {
    filters?: Partial<BackofficeClientDetailsFilters>
    page?: number
    pageSize?: number
  }) => Promise<void>
  setTeamsPage: (page: number) => Promise<void>
  setTeamsPageSize: (pageSize: number) => Promise<void>
  fetchInvoices: (options?: {
    page?: number
    pageSize?: number
    filters?: Partial<BackofficeClientInvoiceFilters>
  }) => Promise<void>
  setInvoicesPage: (page: number) => Promise<void>
  setInvoicesFilters: (filters: Partial<BackofficeClientInvoiceFilters>) => Promise<void>
  acceptances: BackofficeClientAcceptance[]
  isAcceptancesLoading: boolean
  acceptancesError: string | null
  fetchPendingActions: () => Promise<void>
  fetchAcceptances: () => Promise<void>
  cancelPendingAction: (pendingActionId: string) => Promise<string>
  cancelInvoice: (invoiceId: string) => Promise<string>
  markInvoicePaidExternally: (invoiceId: string, input: ExternalPaymentInput) => Promise<string>
  reload: () => Promise<void>
  clearFilters: () => Promise<void>
}

const BackofficeClientDetailsContext = createContext<BackofficeClientDetailsContextValue | undefined>(
  undefined
)

interface BackofficeClientDetailsProviderProps {
  children: ReactNode
  masterId: string
  service: IBackofficeClientDetailsService
}

export function BackofficeClientDetailsProvider({ children, masterId, service }: BackofficeClientDetailsProviderProps) {
  const { tz } = useTimezone()
  const { user } = useBackofficeUser()
  const canManage = !user?.isOperator
  const [details, setDetails] = useState<BackofficeClientDetails | null>(null)
  const [teamsPagination, setTeamsPagination] = useState<BackofficePagination>(
    DEFAULT_TEAMS_PAGINATION
  )
  const [invoices, setInvoices] = useState<BackofficeClientInvoice[]>([])
  const [invoicesPagination, setInvoicesPagination] = useState<BackofficePagination>(
    DEFAULT_INVOICES_PAGINATION
  )
  const [invoiceFilters, setInvoiceFilters] = useState<BackofficeClientInvoiceFilters>(
    DEFAULT_INVOICE_FILTERS
  )
  const [invoicesSummary, setInvoicesSummary] = useState(EMPTY_INVOICES_SUMMARY)
  const [invoicesIncompleteSources, setInvoicesIncompleteSources] = useState<string[]>([])
  const [pendingActions, setPendingActions] = useState<BackofficeClientPendingAction[]>([])
  const [acceptances, setAcceptances] = useState<BackofficeClientAcceptance[]>([])
  const [isAcceptancesLoading, setIsAcceptancesLoading] = useState(false)
  const [acceptancesError, setAcceptancesError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isTeamsLoading, setIsTeamsLoading] = useState(false)
  const [isInvoicesLoading, setIsInvoicesLoading] = useState(true)
  const [isPendingActionsLoading, setIsPendingActionsLoading] = useState(true)
  const [isCancelingPendingAction, setIsCancelingPendingAction] = useState(false)
  const [isCancelingInvoice, setIsCancelingInvoice] = useState(false)
  const [isMarkingInvoicePaidExternally, setIsMarkingInvoicePaidExternally] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [teamsError, setTeamsError] = useState<string | null>(null)
  const [invoicesError, setInvoicesError] = useState<string | null>(null)
  const [pendingActionsError, setPendingActionsError] = useState<string | null>(null)
  const [activeSection, setActiveSection] = useState<ClientDetailsSection>("teams")
  const [filters, setFilters] = useState<BackofficeClientDetailsFilters>(DEFAULT_FILTERS)
  const inFlight = useRef(false)
  const invoicesInFlight = useRef(false)
  const pendingActionsInFlight = useRef(false)
  const hasLoadedDetails = useRef(false)

  const loadDetails = useCallback(async (
    targetFilters: BackofficeClientDetailsFilters,
    targetPage: number,
    targetPageSize: number
  ) => {
    if (inFlight.current) {
      return
    }

    const isInitialLoad = !hasLoadedDetails.current
    inFlight.current = true

    if (isInitialLoad) {
      setIsLoading(true)
      setError(null)
    } else {
      setIsTeamsLoading(true)
      setTeamsError(null)
    }

    try {
      const data = await service.getByMasterId(masterId, {
        query: targetFilters.query.trim() || undefined,
        page: targetPage,
        pageSize: targetPageSize,
      })

      setDetails(data)
      setFilters(targetFilters)
      setTeamsPagination(data.teamsPagination)
      hasLoadedDetails.current = true
    } catch (err) {
      console.error("[BackofficeClientDetailsContext]", err)

      if (isInitialLoad) {
        setError("Erro ao carregar detalhes do usuário")
        setDetails(null)
      } else {
        setTeamsError("Erro ao atualizar tabela de times")
      }

      setTeamsPagination((prev) => ({
        ...prev,
        page: targetPage,
        pageSize: targetPageSize,
      }))
    } finally {
      if (isInitialLoad) {
        setIsLoading(false)
      }

      setIsTeamsLoading(false)
      inFlight.current = false
    }
  }, [masterId, service])

  const loadInvoices = useCallback(async (
    targetPage: number,
    targetPageSize: number,
    targetFilters: BackofficeClientInvoiceFilters
  ) => {
    if (invoicesInFlight.current) {
      return
    }

    invoicesInFlight.current = true
    setIsInvoicesLoading(true)
    setInvoicesError(null)

    try {
      const result = await service.getInvoicesByMasterId(masterId, {
        page: targetPage,
        pageSize: targetPageSize,
        status: targetFilters.status,
        period: targetFilters.period,
        timezone: tz,
      })

      setInvoices(result.items)
      setInvoicesPagination(result.pagination)
      setInvoiceFilters(result.filters)
      setInvoicesSummary(result.summary)
      setInvoicesIncompleteSources(result.incompleteSources)
    } catch (err) {
      console.error("[BackofficeClientDetailsContext][invoices]", err)
      setInvoicesError("Erro ao carregar faturas do cliente")
      setInvoices([])
      setInvoicesSummary(EMPTY_INVOICES_SUMMARY)
      setInvoicesIncompleteSources([])
      setInvoicesPagination((prev) => ({
        ...prev,
        page: targetPage,
        pageSize: targetPageSize,
      }))
    } finally {
      setIsInvoicesLoading(false)
      invoicesInFlight.current = false
    }
  }, [masterId, service, tz])

  const loadPendingActions = useCallback(async () => {
    if (pendingActionsInFlight.current) {
      return
    }

    pendingActionsInFlight.current = true
    setIsPendingActionsLoading(true)
    setPendingActionsError(null)

    try {
      const result = await service.getPendingActionsByMasterId(masterId)
      setPendingActions(result.items)
    } catch (err) {
      console.error("[BackofficeClientDetailsContext][pending-actions]", err)
      setPendingActionsError("Erro ao carregar ações pendentes do cliente")
      setPendingActions([])
    } finally {
      setIsPendingActionsLoading(false)
      pendingActionsInFlight.current = false
    }
  }, [masterId, service])

  const fetchDetails = useCallback(async (options?: {
    filters?: Partial<BackofficeClientDetailsFilters>
    page?: number
    pageSize?: number
  }) => {
    const mergedFilters = {
      ...filters,
      ...(options?.filters ?? {}),
    }

    const page = Math.max(options?.page ?? teamsPagination.page, 1)
    const pageSize = Math.max(options?.pageSize ?? teamsPagination.pageSize, 5)

    await loadDetails(mergedFilters, page, pageSize)
  }, [filters, loadDetails, teamsPagination.page, teamsPagination.pageSize])

  const setTeamsPage = useCallback(async (page: number) => {
    const nextPage = Math.max(page, 1)
    await loadDetails(filters, nextPage, teamsPagination.pageSize)
  }, [filters, loadDetails, teamsPagination.pageSize])

  const setTeamsPageSize = useCallback(async (pageSize: number) => {
    const nextPageSize = Math.max(pageSize, 5)
    await loadDetails(filters, 1, nextPageSize)
  }, [filters, loadDetails])

  const fetchInvoices = useCallback(async (options?: {
    page?: number
    pageSize?: number
    filters?: Partial<BackofficeClientInvoiceFilters>
  }) => {
    const page = Math.max(options?.page ?? invoicesPagination.page, 1)
    const pageSize = Math.max(options?.pageSize ?? invoicesPagination.pageSize, 5)
    const mergedFilters: BackofficeClientInvoiceFilters = {
      ...invoiceFilters,
      ...(options?.filters ?? {}),
    }

    await loadInvoices(page, pageSize, mergedFilters)
  }, [invoiceFilters, invoicesPagination.page, invoicesPagination.pageSize, loadInvoices])

  const setInvoicesPage = useCallback(async (page: number) => {
    const nextPage = Math.max(page, 1)
    await loadInvoices(nextPage, invoicesPagination.pageSize, invoiceFilters)
  }, [invoiceFilters, invoicesPagination.pageSize, loadInvoices])

  const setInvoicesFilters = useCallback(async (
    nextFilters: Partial<BackofficeClientInvoiceFilters>
  ) => {
    const mergedFilters: BackofficeClientInvoiceFilters = {
      ...invoiceFilters,
      ...nextFilters,
    }

    await loadInvoices(1, invoicesPagination.pageSize, mergedFilters)
  }, [invoiceFilters, invoicesPagination.pageSize, loadInvoices])

  const fetchPendingActions = useCallback(async () => {
    await loadPendingActions()
  }, [loadPendingActions])

  const fetchAcceptances = useCallback(async () => {
    setIsAcceptancesLoading(true)
    setAcceptancesError(null)
    try {
      setAcceptances(await service.getAcceptancesByMasterId(masterId))
    } catch (err) {
      console.error("[BackofficeClientDetailsContext][acceptances]", err)
      setAcceptancesError("Erro ao carregar aceites do cliente")
      setAcceptances([])
    } finally {
      setIsAcceptancesLoading(false)
    }
  }, [masterId, service])

  const cancelPendingAction = useCallback(async (pendingActionId: string) => {
    if (isCancelingPendingAction) {
      throw new Error("Cancelamento já em andamento")
    }

    setIsCancelingPendingAction(true)
    try {
      const result = await service.cancelPendingAction(masterId, pendingActionId)
      await Promise.all([
        loadPendingActions(),
        loadInvoices(invoicesPagination.page, invoicesPagination.pageSize, invoiceFilters),
      ])
      return result.message
    } finally {
      setIsCancelingPendingAction(false)
    }
  }, [
    invoiceFilters,
    invoicesPagination.page,
    invoicesPagination.pageSize,
    isCancelingPendingAction,
    loadInvoices,
    loadPendingActions,
    masterId,
    service,
  ])

  const cancelInvoice = useCallback(async (invoiceId: string) => {
    if (isCancelingInvoice) {
      throw new Error("Cancelamento já em andamento")
    }

    setIsCancelingInvoice(true)
    try {
      const result = await service.cancelInvoice(masterId, invoiceId)
      await loadInvoices(invoicesPagination.page, invoicesPagination.pageSize, invoiceFilters)
      return result.message
    } finally {
      setIsCancelingInvoice(false)
    }
  }, [
    invoiceFilters,
    invoicesPagination.page,
    invoicesPagination.pageSize,
    isCancelingInvoice,
    loadInvoices,
    masterId,
    service,
  ])

  const markInvoicePaidExternally = useCallback(
    async (invoiceId: string, input: ExternalPaymentInput) => {
      if (isMarkingInvoicePaidExternally) {
        throw new Error("Baixa externa já em andamento")
      }

      setIsMarkingInvoicePaidExternally(true)
      try {
        const result = await service.markInvoicePaidExternally(masterId, invoiceId, input)
        await Promise.all([
          loadInvoices(invoicesPagination.page, invoicesPagination.pageSize, invoiceFilters),
          loadPendingActions(),
        ])
        return result.message
      } finally {
        setIsMarkingInvoicePaidExternally(false)
      }
    },
    [
      invoiceFilters,
      invoicesPagination.page,
      invoicesPagination.pageSize,
      isMarkingInvoicePaidExternally,
      loadInvoices,
      loadPendingActions,
      masterId,
      service,
    ]
  )

  const reload = useCallback(async () => {
    await Promise.all([
      loadDetails(filters, teamsPagination.page, teamsPagination.pageSize),
      loadInvoices(invoicesPagination.page, invoicesPagination.pageSize, invoiceFilters),
      loadPendingActions(),
    ])
  }, [
    filters,
    invoiceFilters,
    invoicesPagination.page,
    invoicesPagination.pageSize,
    loadDetails,
    loadInvoices,
    loadPendingActions,
    teamsPagination.page,
    teamsPagination.pageSize,
  ])

  const clearFilters = useCallback(async () => {
    await loadDetails(DEFAULT_FILTERS, 1, teamsPagination.pageSize)
  }, [loadDetails, teamsPagination.pageSize])

  useEffect(() => {
    void Promise.all([
      loadDetails(DEFAULT_FILTERS, 1, DEFAULT_TEAMS_PAGINATION.pageSize),
      loadInvoices(1, DEFAULT_INVOICES_PAGINATION.pageSize, DEFAULT_INVOICE_FILTERS),
      loadPendingActions(),
    ])
  }, [loadDetails, loadInvoices, loadPendingActions])

  const teams = details?.teams ?? []

  return (
    <BackofficeClientDetailsContext.Provider
      value={{
        masterId,
        service,
        canManage,
        details,
        teams,
        teamsPagination,
        invoices,
        invoicesPagination,
        invoiceFilters,
        invoicesSummary,
        invoicesIncompleteSources,
        pendingActions,
        isLoading,
        isTeamsLoading,
        isInvoicesLoading,
        isPendingActionsLoading,
        isCancelingPendingAction,
        isCancelingInvoice,
        isMarkingInvoicePaidExternally,
        error,
        teamsError,
        invoicesError,
        pendingActionsError,
        activeSection,
        setActiveSection,
        filters,
        setFilters,
        fetchDetails,
        setTeamsPage,
        setTeamsPageSize,
        fetchInvoices,
        setInvoicesPage,
        setInvoicesFilters,
        acceptances,
        isAcceptancesLoading,
        acceptancesError,
        fetchPendingActions,
        fetchAcceptances,
        cancelPendingAction,
        cancelInvoice,
        markInvoicePaidExternally,
        reload,
        clearFilters,
      }}
    >
      {children}
    </BackofficeClientDetailsContext.Provider>
  )
}

export function useBackofficeClientDetails() {
  const context = useContext(BackofficeClientDetailsContext)
  if (!context) {
    throw new Error("useBackofficeClientDetails must be used within BackofficeClientDetailsProvider")
  }
  return context
}
