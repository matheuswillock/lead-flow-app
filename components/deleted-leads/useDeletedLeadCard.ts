"use client"

import { useCallback, useRef, useState } from "react"
import type { DeletedLeadCard } from "@/lib/leads/deleted-lead-card"
import type { DeletedLeadItem } from "./deletedLeadTypes"
import { createLatestRequestGate } from "./latestRequestGate"

export type DeletedLeadCardState = {
  item: DeletedLeadItem
  card: DeletedLeadCard | null
  error: string | null
}

/** Card completo aberto na tela: carrega ao abrir, permite tentar de novo e ignora resposta de lead anterior. */
export function useDeletedLeadCard(fetchCard: (leadId: string) => Promise<DeletedLeadCard>) {
  const [state, setState] = useState<DeletedLeadCardState | null>(null)
  const gateRef = useRef(createLatestRequestGate())

  const open = useCallback(
    (item: DeletedLeadItem) => {
      const token = gateRef.current.begin()
      setState({ item, card: null, error: null })
      fetchCard(item.id)
        .then((card) => {
          if (gateRef.current.isLatest(token)) setState({ item, card, error: null })
        })
        .catch((error: unknown) => {
          if (!gateRef.current.isLatest(token)) return
          const message = error instanceof Error && error.message ? error.message : "Não foi possível carregar este lead."
          setState({ item, card: null, error: message })
        })
    },
    [fetchCard],
  )

  const close = useCallback(() => {
    gateRef.current.begin()
    setState(null)
  }, [])

  return { cardState: state, openCard: open, closeCard: close }
}
