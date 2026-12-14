"use client"

import { useCallback, useState } from "react"

import { useCardTokenization } from "./useCardTokenization"

type Payer = { fullName: string; email: string; cnpj: string; phone: string }

/**
 * Estado do cartão nos checkouts, igual para qualquer provedor: parcelas escolhidas e o último token
 * gerado. O token vale uma cobrança, então é gerado só ao pagar.
 */
export function useCardCheckout(provider: string | null) {
  const tokenization = useCardTokenization(provider)
  const { tokenizeCard: tokenize } = tokenization
  const [installmentsChoice, setInstallmentsChoice] = useState(1)
  const [cardToken, setCardToken] = useState<string | null>(null)

  const tokenizeCard = useCallback(
    async (payer: Payer): Promise<string | null> => {
      const token = await tokenize(payer)
      setCardToken(token)
      return token
    },
    [tokenize],
  )

  return {
    cardFieldRef: tokenization.cardFieldRef,
    cardError: tokenization.cardError,
    isTokenizing: tokenization.isTokenizing,
    installmentsChoice,
    setInstallmentsChoice,
    cardToken,
    cardLastFour: tokenization.lastFour,
    tokenizeCard,
  }
}
