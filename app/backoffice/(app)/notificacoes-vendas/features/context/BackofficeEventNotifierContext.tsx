"use client"

import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { toast } from "@/components/smoothui/toast"
import type { IBackofficeEventNotifierService } from "../services/IBackofficeEventNotifierService"
import type {
  BackofficeEventCatalogItemDto,
  BackofficeEventNotifierConfigDto,
  BackofficeEventNotifierDeliveryDto,
  BackofficeEventNotifierOverviewDto,
  BackofficeEventNotifierVariableDto,
  CreateBackofficeEventNotifierPayload,
  TestBackofficeEventNotifierPayload,
  UpdateBackofficeEventNotifierPayload,
} from "./BackofficeEventNotifierTypes"

const DELIVERIES_POLL_INTERVAL_MS = 5_000

export interface BackofficeEventNotifierContextState {
  isLoading: boolean
  isRefreshing: boolean
  error: string | null
  isSaving: boolean
  isDeleting: boolean
  isTesting: boolean
  retryingId: string | null
  overview: BackofficeEventNotifierOverviewDto | null
  events: BackofficeEventCatalogItemDto[]
  configs: BackofficeEventNotifierConfigDto[]
  variables: BackofficeEventNotifierVariableDto[]
  deliveries: BackofficeEventNotifierDeliveryDto[]
  refresh: (options?: { silent?: boolean }) => Promise<void>
  createConfig: (payload: CreateBackofficeEventNotifierPayload) => Promise<BackofficeEventNotifierConfigDto | null>
  saveConfig: (payload: UpdateBackofficeEventNotifierPayload) => Promise<BackofficeEventNotifierConfigDto | null>
  deleteConfig: (id: string) => Promise<boolean>
  sendTest: (payload: TestBackofficeEventNotifierPayload) => Promise<boolean>
  retryDelivery: (deliveryId: string) => Promise<void>
}

export const BackofficeEventNotifierContext = createContext<
  BackofficeEventNotifierContextState | undefined
>(undefined)

export function BackofficeEventNotifierProvider({
  service,
  children,
}: {
  service: IBackofficeEventNotifierService
  children: ReactNode
}) {
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [isTesting, setIsTesting] = useState(false)
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const [overview, setOverview] = useState<BackofficeEventNotifierOverviewDto | null>(null)

  const inFlightRef = useRef(false)
  const hasLoadedRef = useRef(false)

  const refresh = useCallback(
    async (options?: { silent?: boolean }) => {
      if (inFlightRef.current) return
      inFlightRef.current = true
      const silent = options?.silent ?? false
      if (silent) {
        setIsRefreshing(true)
      } else {
        setIsLoading(true)
        setError(null)
      }
      try {
        const data = await service.getOverview()
        setOverview(data)
        hasLoadedRef.current = true
        setError(null)
      } catch (err) {
        if (!silent || !hasLoadedRef.current) {
          setError(err instanceof Error ? err.message : "Erro ao carregar central de notificações")
        }
      } finally {
        if (silent) {
          setIsRefreshing(false)
        } else {
          setIsLoading(false)
        }
        inFlightRef.current = false
      }
    },
    [service]
  )

  useEffect(() => {
    if (!hasLoadedRef.current) {
      void refresh()
    }
  }, [refresh])

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "hidden") return
      void refresh({ silent: true })
    }, DELIVERIES_POLL_INTERVAL_MS)

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refresh({ silent: true })
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => {
      window.clearInterval(intervalId)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [refresh])

  const createConfig = useCallback(
    async (
      payload: CreateBackofficeEventNotifierPayload
    ): Promise<BackofficeEventNotifierConfigDto | null> => {
      if (isSaving) return null
      setIsSaving(true)
      try {
        const created = await service.createConfig(payload)
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                configs: [...(prev.configs ?? []), created],
              }
            : prev
        )
        toast.success("Webhook adicionado à central")
        return created
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erro ao adicionar webhook")
        return null
      } finally {
        setIsSaving(false)
      }
    },
    [isSaving, service]
  )

  const saveConfig = useCallback(
    async (
      payload: UpdateBackofficeEventNotifierPayload
    ): Promise<BackofficeEventNotifierConfigDto | null> => {
      if (isSaving) return null
      setIsSaving(true)
      try {
        const updated = await service.updateConfig(payload)
        setOverview((prev) => {
          if (!prev) return prev
          const exists = (prev.configs ?? []).some((item) => item.id === updated.id)
          const nextConfigs = exists
            ? (prev.configs ?? []).map((item) => (item.id === updated.id ? updated : item))
            : [...(prev.configs ?? []), updated]
          return {
            ...prev,
            config: updated.eventKey === "purchase_confirmed" ? updated : prev.config,
            configs: nextConfigs,
          }
        })
        toast.success("Configuração do webhook salva")
        return updated
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erro ao salvar configuração")
        return null
      } finally {
        setIsSaving(false)
      }
    },
    [isSaving, service]
  )

  const deleteConfig = useCallback(
    async (id: string): Promise<boolean> => {
      if (isDeleting) return false
      setIsDeleting(true)
      try {
        await service.deleteConfig(id)
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                configs: (prev.configs ?? []).filter((item) => item.id !== id),
              }
            : prev
        )
        toast.success("Webhook removido")
        return true
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erro ao remover webhook")
        return false
      } finally {
        setIsDeleting(false)
      }
    },
    [isDeleting, service]
  )

  const sendTest = useCallback(
    async (payload: TestBackofficeEventNotifierPayload): Promise<boolean> => {
      if (isTesting) return false
      setIsTesting(true)
      try {
        const result = await service.sendTest(payload)
        toast.success(`Webhook de teste enviado (HTTP ${result.statusCode ?? 200})`)
        return true
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Falha ao enviar webhook de teste")
        return false
      } finally {
        setIsTesting(false)
        await refresh({ silent: true })
      }
    },
    [isTesting, refresh, service]
  )

  const retryDelivery = useCallback(
    async (deliveryId: string): Promise<void> => {
      if (retryingId) return
      setRetryingId(deliveryId)
      try {
        const updated = await service.retryDelivery(deliveryId)
        setOverview((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            deliveries: prev.deliveries.map((item) =>
              item.id === deliveryId ? updated : item
            ),
          }
        })
        toast.success("Webhook reenviado com sucesso")
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Falha ao reenviar entrega")
        await refresh({ silent: true })
      } finally {
        setRetryingId(null)
      }
    },
    [refresh, retryingId, service]
  )

  return (
    <BackofficeEventNotifierContext.Provider
      value={{
        isLoading,
        isRefreshing,
        error,
        isSaving,
        isDeleting,
        isTesting,
        retryingId,
        overview,
        events: overview?.events ?? [],
        configs: overview?.configs ?? [],
        variables: overview?.variables ?? [],
        deliveries: overview?.deliveries ?? [],
        refresh,
        createConfig,
        saveConfig,
        deleteConfig,
        sendTest,
        retryDelivery,
      }}
    >
      {children}
    </BackofficeEventNotifierContext.Provider>
  )
}
