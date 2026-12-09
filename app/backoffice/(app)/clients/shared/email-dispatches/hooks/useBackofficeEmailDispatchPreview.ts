"use client"

import { useCallback, useState } from "react"
import { fetchEmailDispatchPreview } from "../service"
import type { BackofficeEmailDispatchPreview, BackofficeEmailDispatchSource } from "../types"

export function useBackofficeEmailDispatchPreview() {
  const [open, setOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<BackofficeEmailDispatchPreview | null>(null)

  const openPreview = useCallback(
    async (source: BackofficeEmailDispatchSource, id: string) => {
      setOpen(true)
      setIsLoading(true)
      setError(null)
      setPreview(null)

      try {
        const result = await fetchEmailDispatchPreview(source, id)
        setPreview(result)
      } catch (err) {
        console.error("[useBackofficeEmailDispatchPreview][openPreview]", err)
        setError(
          err instanceof Error ? err.message : "Não foi possível carregar o conteúdo do e-mail."
        )
      } finally {
        setIsLoading(false)
      }
    },
    []
  )

  const closePreview = useCallback(() => {
    setOpen(false)
  }, [])

  return {
    open,
    isLoading,
    error,
    preview,
    openPreview,
    closePreview,
  }
}
