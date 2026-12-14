"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useBackofficeUser } from "@/app/backoffice/context/BackofficeUserContext"
import { toast } from "@/components/smoothui/toast"
import { toUserToastMessage } from "@/lib/ui/to-user-toast-message"
import type { IBackofficeFeatureWaitlistService } from "../services/IBackofficeFeatureWaitlistService"
import { backofficeFeatureWaitlistService } from "../services/BackofficeFeatureWaitlistService"
import type {
  BackofficeWaitlistEntryRecord,
  BackofficeWaitlistFeatureSummary,
  BackofficeWaitlistRoleFilter,
} from "./BackofficeFeatureWaitlistTypes"

export interface BackofficeFeatureWaitlistHookValue {
  features: BackofficeWaitlistFeatureSummary[]
  selectedFeatureId: string | null
  selectedFeature: BackofficeWaitlistFeatureSummary | null
  entries: BackofficeWaitlistEntryRecord[]
  filteredEntries: BackofficeWaitlistEntryRecord[]
  isLoading: boolean
  isRemoving: boolean
  canManage: boolean
  searchQuery: string
  roleFilter: BackofficeWaitlistRoleFilter
  entryToDelete: BackofficeWaitlistEntryRecord | null
  setSearchQuery: (value: string) => void
  setRoleFilter: (value: BackofficeWaitlistRoleFilter) => void
  selectFeature: (featureId: string) => Promise<void>
  refresh: () => Promise<void>
  openDeleteDialog: (entry: BackofficeWaitlistEntryRecord) => void
  closeDeleteDialog: () => void
  confirmDelete: () => Promise<void>
}

export function useBackofficeFeatureWaitlistHook(
  waitlistService: IBackofficeFeatureWaitlistService = backofficeFeatureWaitlistService
): BackofficeFeatureWaitlistHookValue {
  const { user } = useBackofficeUser()
  const canManage = !user?.isOperator

  const [features, setFeatures] = useState<BackofficeWaitlistFeatureSummary[]>([])
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null)
  const [entries, setEntries] = useState<BackofficeWaitlistEntryRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRemoving, setIsRemoving] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [roleFilter, setRoleFilter] = useState<BackofficeWaitlistRoleFilter>("all")
  const [entryToDelete, setEntryToDelete] = useState<BackofficeWaitlistEntryRecord | null>(null)

  const selectedFeatureIdRef = useRef<string | null>(null)
  selectedFeatureIdRef.current = selectedFeatureId

  const loadOverview = useCallback(
    async (featureId?: string | null) => {
      setIsLoading(true)
      try {
        const overview = await waitlistService.getOverview(featureId)
        setFeatures(overview.features)
        setSelectedFeatureId(overview.selectedFeatureId)
        setEntries(overview.entries)
      } catch (error) {
        toast.error(toUserToastMessage(error))
      } finally {
        setIsLoading(false)
      }
    },
    [waitlistService]
  )

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  const selectFeature = useCallback(
    async (featureId: string) => {
      await loadOverview(featureId)
    },
    [loadOverview]
  )

  const refresh = useCallback(async () => {
    await loadOverview(selectedFeatureIdRef.current)
  }, [loadOverview])

  const openDeleteDialog = useCallback((entry: BackofficeWaitlistEntryRecord) => {
    setEntryToDelete(entry)
  }, [])

  const closeDeleteDialog = useCallback(() => {
    if (!isRemoving) {
      setEntryToDelete(null)
    }
  }, [isRemoving])

  const confirmDelete = useCallback(async () => {
    if (!entryToDelete || isRemoving) return

    setIsRemoving(true)
    try {
      await waitlistService.removeEntry(entryToDelete.id)
      const removedId = entryToDelete.id
      const removedFeatureId = entryToDelete.featureId
      setEntries((prev) => prev.filter((item) => item.id !== removedId))
      setFeatures((prev) =>
        prev.map((feature) =>
          feature.id === removedFeatureId
            ? { ...feature, entryCount: Math.max(0, feature.entryCount - 1) }
            : feature
        )
      )
      setEntryToDelete(null)
      toast.success("Inscrição removida da lista de espera")
    } catch (error) {
      toast.error(toUserToastMessage(error))
    } finally {
      setIsRemoving(false)
    }
  }, [entryToDelete, isRemoving, waitlistService])

  const selectedFeature = useMemo(
    () => features.find((item) => item.id === selectedFeatureId) ?? null,
    [features, selectedFeatureId]
  )

  const filteredEntries = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase()

    return entries.filter((entry) => {
      if (roleFilter !== "all" && entry.requesterRole !== roleFilter) {
        return false
      }
      if (!normalizedSearch) {
        return true
      }

      const haystack = [
        entry.userName,
        entry.userEmail,
        entry.contactPhone ?? "",
        entry.accountName ?? "",
        entry.teamName ?? "",
        entry.notes ?? "",
      ]
        .join(" ")
        .toLowerCase()

      return haystack.includes(normalizedSearch)
    })
  }, [entries, roleFilter, searchQuery])

  return {
    features,
    selectedFeatureId,
    selectedFeature,
    entries,
    filteredEntries,
    isLoading,
    isRemoving,
    canManage,
    searchQuery,
    roleFilter,
    entryToDelete,
    setSearchQuery,
    setRoleFilter,
    selectFeature,
    refresh,
    openDeleteDialog,
    closeDeleteDialog,
    confirmDelete,
  }
}
