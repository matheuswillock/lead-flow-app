"use client"

import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"
import type { IBackofficeEventNotifierService } from "../services/IBackofficeEventNotifierService"
import type {
  BackofficeEventNotifierDeliveryDto,
  BackofficeEventNotifierOverviewDto,
  BackofficeEventNotifierVariableDto,
  TestBackofficeEventNotifierPayload,
  UpdateBackofficeEventNotifierPayload,
} from "./BackofficeEventNotifierTypes"

const DELIVERIES_POLL_INTERVAL_MS = 5_000

export interface BackofficeEventNotifierContextState {
  isLoading: boolean
  isRefreshing: boolean
  error: string | null
  isSaving: boolean
  isTesting: boolean
  retryingId: string | null
  overview: BackofficeEventNotifierOverviewDto | null
  variables: BackofficeEventNotifierVariableDto[]
  deliveries: BackofficeEventNotifierDeliveryDto[]
  refresh: (options?: { silent?: boolean }) => Promise<void>
  saveConfig: (payload: UpdateBackofficeEventNotifierPayload) => Promise<boolean>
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
          setError(err instanceof Error ? err.message : "Erro ao carregar notificador")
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

  const saveConfig = useCallback(
    async (payload: UpdateBackofficeEventNotifierPayload): Promise<boolean> => {
      if (isSaving) return false
      setIsSaving(true)
      try {
        const updated = await service.updateConfig(payload)
        setOverview((prev) => (prev ? { ...prev, config: updated } : prev))
        toast.success("Configuração do notificador salva")
        return true
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erro ao salvar configuração")
        return false
      } finally {
        setIsSaving(false)
      }
    },
    [isSaving, service]
  )

  const sendTest = useCallback(
    async (payload: TestBackofficeEventNotifierPayload): Promise<boolean> => {
      if (isTesting) return false
      setIsTesting(true)
      try {
        const result = await service.sendTest(payload)
        toast.success(
          `Webhook de teste enviado (HTTP ${result.statusCode ?? 200})`
        )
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
        await refresh()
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
        isTesting,
        retryingId,
        overview,
        variables: overview?.variables ?? [],
        deliveries: overview?.deliveries ?? [],
        refresh,
        saveConfig,
        sendTest,
        retryDelivery,
      }}
    >
      {children}
    </BackofficeEventNotifierContext.Provider>
  )
}
