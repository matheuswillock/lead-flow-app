"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

type ReadOnlyRedirectProps = {
  href: string
  message?: string
}

/** Rota fora do que o modo somente leitura permite: nada é exibido, a pessoa volta ao CRM (ou à lista da área, em entradas de escrita). */
export function ReadOnlyRedirect({ href, message = "Abrindo o CRM..." }: ReadOnlyRedirectProps) {
  const router = useRouter()

  useEffect(() => {
    router.replace(href)
  }, [href, router])

  return (
    <p
      role="status"
      data-testid="read-only-redirect"
      data-href={href}
      className="p-4 text-sm text-muted-foreground"
    >
      {message}
    </p>
  )
}
