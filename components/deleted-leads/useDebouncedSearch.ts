"use client"

import { useCallback, useEffect, useRef, useState } from "react"

const SEARCH_DEBOUNCE_MS = 350

/** Busca com atraso: o filtro só muda quando a pessoa para de digitar. Devolve o texto do campo, como mudá-lo e como limpá-lo. */
export function useDebouncedSearch(value: string, onChange: (value: string) => void) {
  const [draft, setDraft] = useState(value)
  /** Último valor que este campo mandou: quando a URL o devolve, o que foi digitado depois não se perde. */
  const lastSentRef = useRef(value)

  useEffect(() => {
    if (value === lastSentRef.current) return
    lastSentRef.current = value
    setDraft(value)
  }, [value])

  useEffect(() => {
    const next = draft.trim()
    if (next === lastSentRef.current) return
    const timer = window.setTimeout(() => {
      lastSentRef.current = next
      onChange(next)
    }, SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [draft, onChange])

  /** Para "Limpar filtros": o campo já fica vazio, e o que for digitado antes de a URL mudar não se perde. */
  const clearDraft = useCallback(() => {
    lastSentRef.current = ""
    setDraft("")
  }, [])

  return { draft, setDraft, clearDraft }
}
