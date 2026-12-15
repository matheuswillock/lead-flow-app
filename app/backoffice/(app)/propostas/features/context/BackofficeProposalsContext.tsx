"use client"

import { createContext, useCallback, useEffect, useState, type ReactNode } from "react"
import { toastUserError } from "@/lib/ui/to-user-toast-message"
import { useBackofficeUser } from "@/app/backoffice/context/BackofficeUserContext"
import type {
  BackofficeProposalItem,
  BackofficeProposalLeadOption,
  BackofficeProposalProductOption,
  BackofficeProposalStatusKey,
  CreateBackofficeProposalPayload,
} from "./BackofficeProposalsTypes"
import type { IBackofficeProposalsService } from "../services/IBackofficeProposalsService"

export type BackofficeProposalsContextValue = {
  proposals: BackofficeProposalItem[]
  leads: BackofficeProposalLeadOption[]
  products: BackofficeProposalProductOption[]
  isLoading: boolean
  canManage: boolean
  search: string
  statusFilter: BackofficeProposalStatusKey | "all"
  setSearch: (value: string) => void
  setStatusFilter: (value: BackofficeProposalStatusKey | "all") => void
  refresh: () => Promise<void>
  createProposal: (payload: CreateBackofficeProposalPayload) => Promise<BackofficeProposalItem>
  markSent: (proposalId: string) => Promise<BackofficeProposalItem>
  revokeProposal: (proposalId: string) => Promise<BackofficeProposalItem>
}

export const BackofficeProposalsContext = createContext<BackofficeProposalsContextValue | null>(null)

export function BackofficeProposalsProvider({
  service,
  children,
}: {
  service: IBackofficeProposalsService
  children: ReactNode
}) {
  const { user } = useBackofficeUser()
  const canManage = Boolean(user?.fullAccess)
  const [proposals, setProposals] = useState<BackofficeProposalItem[]>([])
  const [leads, setLeads] = useState<BackofficeProposalLeadOption[]>([])
  const [products, setProducts] = useState<BackofficeProposalProductOption[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<BackofficeProposalStatusKey | "all">("all")

  const refresh = useCallback(async () => {
    setIsLoading(true)
    try {
      const [proposalRows, leadRows, productRows] = await Promise.all([
        service.listProposals({
          status: statusFilter === "all" ? undefined : statusFilter,
          search: search.trim() || undefined,
        }),
        service.listLeads(),
        service.listProducts(),
      ])
      setProposals(proposalRows)
      setLeads(leadRows)
      setProducts(productRows)
    } catch (error) {
      console.error("[BackofficeProposalsContext][refresh]", error)
      toastUserError(error)
    } finally {
      setIsLoading(false)
    }
  }, [service, statusFilter, search])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const createProposal = useCallback(
    async (payload: CreateBackofficeProposalPayload) => {
      const created = await service.createProposal(payload)
      setProposals((prev) => [created, ...prev])
      if (payload.newProduct) {
        void service.listProducts().then(setProducts).catch(() => undefined)
      }
      return created
    },
    [service]
  )

  const markSent = useCallback(
    async (proposalId: string) => {
      const updated = await service.markSent(proposalId)
      setProposals((prev) => prev.map((item) => (item.id === proposalId ? updated : item)))
      return updated
    },
    [service]
  )

  const revokeProposal = useCallback(
    async (proposalId: string) => {
      const updated = await service.revokeProposal(proposalId)
      setProposals((prev) => prev.map((item) => (item.id === proposalId ? updated : item)))
      return updated
    },
    [service]
  )

  return (
    <BackofficeProposalsContext.Provider
      value={{
        proposals,
        leads,
        products,
        isLoading,
        canManage,
        search,
        statusFilter,
        setSearch,
        setStatusFilter,
        refresh,
        createProposal,
        markSent,
        revokeProposal,
      }}
    >
      {children}
    </BackofficeProposalsContext.Provider>
  )
}
