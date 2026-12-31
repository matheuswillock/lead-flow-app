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
import type { ExternalPaymentInput } from "../../../../features/context/BackofficeClientDetailsTypes"
import type { BackofficeClientInvoiceDetails, InvoiceHistory } from "./BackofficeClientInvoiceDetailsTypes"
import type { IBackofficeClientInvoiceDetailsService } from "../services/IBackofficeClientInvoiceDetailsService"

interface BackofficeClientInvoiceDetailsContextValue {
  invoice: BackofficeClientInvoiceDetails | null
  isLoading: boolean
  isSendingNotification: boolean
  isUpdatingInvoice: boolean
  isDeletingInvoice: boolean
  isMarkingPaidExternally: boolean
  error: string | null
  history: InvoiceHistory | null
  isHistoryLoading: boolean
  historyError: string | null
  reload: () => Promise<void>
  reloadHistory: () => Promise<void>
  sendStatusNotification: () => Promise<string>
  updateInvoice: (data: { value: number; dueDate: string }) => Promise<void>
  deleteInvoice: () => Promise<string>
  markPaidExternally: (input: ExternalPaymentInput) => Promise<string>
}

const BackofficeClientInvoiceDetailsContext = createContext<
  BackofficeClientInvoiceDetailsContextValue | undefined
>(undefined)

interface BackofficeClientInvoiceDetailsProviderProps {
  children: ReactNode
  masterId: string
  invoiceId: string
  service: IBackofficeClientInvoiceDetailsService
}

export function BackofficeClientInvoiceDetailsProvider({
  children,
  masterId,
  invoiceId,
  service,
}: BackofficeClientInvoiceDetailsProviderProps) {
  const [invoice, setInvoice] = useState<BackofficeClientInvoiceDetails | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSendingNotification, setIsSendingNotification] = useState(false)
  const [isUpdatingInvoice, setIsUpdatingInvoice] = useState(false)
  const [isDeletingInvoice, setIsDeletingInvoice] = useState(false)
  const [isMarkingPaidExternally, setIsMarkingPaidExternally] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<InvoiceHistory | null>(null)
  const [isHistoryLoading, setIsHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const inFlight = useRef(false)

  const loadInvoice = useCallback(async () => {
    if (inFlight.current) return

    inFlight.current = true
    setIsLoading(true)
    setError(null)

    try {
      const data = await service.getById(masterId, invoiceId)
      setInvoice(data)
    } catch (err) {
      console.error("[BackofficeClientInvoiceDetailsContext]", err)
      setError("Não foi possível carregar os detalhes da fatura")
      setInvoice(null)
    } finally {
      setIsLoading(false)
      inFlight.current = false
    }
  }, [invoiceId, masterId, service])

  const loadHistory = useCallback(async () => {
    setIsHistoryLoading(true)
    setHistoryError(null)
    try {
      setHistory(await service.getHistory(masterId, invoiceId))
    } catch (err) {
      console.error("[BackofficeClientInvoiceDetailsContext][history]", err)
      setHistoryError("Não foi possível carregar o histórico")
    } finally {
      setIsHistoryLoading(false)
    }
  }, [invoiceId, masterId, service])

  useEffect(() => {
    void loadInvoice()
    void loadHistory()
  }, [loadHistory, loadInvoice])

  const sendStatusNotification = useCallback(async () => {
    if (isSendingNotification) {
      return "Envio de notificação já em andamento"
    }

    setIsSendingNotification(true)

    try {
      const result = await service.notifyStatusEmail(masterId, invoiceId)
      void loadHistory()
      return result.message
    } finally {
      setIsSendingNotification(false)
    }
  }, [invoiceId, isSendingNotification, loadHistory, masterId, service])

  const updateInvoice = useCallback(
    async (data: { value: number; dueDate: string }) => {
      if (isUpdatingInvoice) return

      setIsUpdatingInvoice(true)
      try {
        await service.updateInvoice(masterId, invoiceId, data)
        await loadInvoice()
      } finally {
        setIsUpdatingInvoice(false)
      }
    },
    [invoiceId, isUpdatingInvoice, loadInvoice, masterId, service]
  )

  const deleteInvoice = useCallback(async () => {
    if (isDeletingInvoice) {
      return "Remoção de cobrança já em andamento"
    }

    setIsDeletingInvoice(true)
    try {
      const result = await service.deleteInvoice(masterId, invoiceId)
      return result.message
    } finally {
      setIsDeletingInvoice(false)
    }
  }, [invoiceId, isDeletingInvoice, masterId, service])

  const markPaidExternally = useCallback(
    async (input: ExternalPaymentInput) => {
      if (isMarkingPaidExternally) {
        return "Baixa externa já em andamento"
      }

      setIsMarkingPaidExternally(true)
      try {
        const result = await service.markPaidExternally(masterId, invoiceId, input)
        await Promise.all([loadInvoice(), loadHistory()])
        return result.message
      } finally {
        setIsMarkingPaidExternally(false)
      }
    },
    [invoiceId, isMarkingPaidExternally, loadHistory, loadInvoice, masterId, service]
  )

  return (
    <BackofficeClientInvoiceDetailsContext.Provider
      value={{
        invoice,
        isLoading,
        isSendingNotification,
        isUpdatingInvoice,
        isDeletingInvoice,
        isMarkingPaidExternally,
        error,
        history,
        isHistoryLoading,
        historyError,
        reload: loadInvoice,
        reloadHistory: loadHistory,
        sendStatusNotification,
        updateInvoice,
        deleteInvoice,
        markPaidExternally,
      }}
    >
      {children}
    </BackofficeClientInvoiceDetailsContext.Provider>
  )
}

export function useBackofficeClientInvoiceDetails() {
  const context = useContext(BackofficeClientInvoiceDetailsContext)
  if (!context) {
    throw new Error(
      "useBackofficeClientInvoiceDetails must be used within BackofficeClientInvoiceDetailsProvider"
    )
  }
  return context
}
