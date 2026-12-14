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
import type {
  IBackofficePaymentsService,
  BackofficePaymentItem,
  CreatePaymentFormData,
} from "../services/IBackofficePaymentsService"
import type {
  BackofficeCardCheckout,
  BackofficeClientItem,
  MarkPaymentPaidExternallyInput,
} from "../services/IBackofficePaymentsService"
import { useBackofficeUser } from "@/app/backoffice/context/BackofficeUserContext"

interface PaymentsContextValue {
  payments: BackofficePaymentItem[]
  clients: BackofficeClientItem[]
  isLoading: boolean
  isCreating: boolean
  isMarkingPaidExternally: boolean
  error: string | null
  canManage: boolean
  fetchPayments: () => Promise<void>
  createPayment: (data: CreatePaymentFormData) => Promise<BackofficePaymentItem>
  loadCardCheckout: () => Promise<BackofficeCardCheckout>
  markPaymentPaidExternally: (paymentId: string, input: MarkPaymentPaidExternallyInput) => Promise<string>
}

const BackofficePaymentsContext = createContext<PaymentsContextValue | undefined>(undefined)

interface Props {
  children: ReactNode
  paymentsService: IBackofficePaymentsService
}

export function BackofficePaymentsProvider({ children, paymentsService }: Props) {
  const { user } = useBackofficeUser()
  const canManage = !user?.isOperator
  const [payments, setPayments] = useState<BackofficePaymentItem[]>([])
  const [clients, setClients] = useState<BackofficeClientItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [isMarkingPaidExternally, setIsMarkingPaidExternally] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)

  const fetchPayments = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    setIsLoading(true)
    setError(null)
    try {
      const [paymentsData, clientsData] = await Promise.all([
        paymentsService.list(),
        paymentsService.listClients(),
      ])
      setPayments(paymentsData)
      setClients(clientsData)
    } catch (err) {
      console.error("[BackofficePaymentsContext]", err)
      setError("Erro ao carregar cobranças")
    } finally {
      setIsLoading(false)
      inFlight.current = false
    }
  }, [paymentsService])

  useEffect(() => {
    fetchPayments()
  }, [fetchPayments])

  const createPayment = useCallback(
    async (data: CreatePaymentFormData) => {
      setIsCreating(true)
      try {
        const created = await paymentsService.create(data)
        await fetchPayments()
        return created
      } finally {
        setIsCreating(false)
      }
    },
    [paymentsService, fetchPayments]
  )

  const markPaymentPaidExternally = useCallback(
    async (paymentId: string, input: MarkPaymentPaidExternallyInput) => {
      setIsMarkingPaidExternally(true)
      try {
        const message = await paymentsService.markPaidExternally(paymentId, input)
        await fetchPayments()
        return message
      } finally {
        setIsMarkingPaidExternally(false)
      }
    },
    [paymentsService, fetchPayments]
  )

  const loadCardCheckout = useCallback(() => paymentsService.loadCardCheckout(), [paymentsService])

  return (
    <BackofficePaymentsContext.Provider
      value={{
        payments,
        clients,
        isLoading,
        isCreating,
        isMarkingPaidExternally,
        error,
        canManage,
        fetchPayments,
        createPayment,
        loadCardCheckout,
        markPaymentPaidExternally,
      }}
    >
      {children}
    </BackofficePaymentsContext.Provider>
  )
}

export function useBackofficePayments(): PaymentsContextValue {
  const ctx = useContext(BackofficePaymentsContext)
  if (!ctx) throw new Error("useBackofficePayments must be used within BackofficePaymentsProvider")
  return ctx
}
