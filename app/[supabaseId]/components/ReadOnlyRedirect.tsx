"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { motion, useReducedMotion } from "framer-motion"

type ReadOnlyRedirectProps = {
  href: string
  message?: string
}

/** Rota fora do que o modo somente leitura permite: exibe carregamento animado enquanto redireciona ao CRM (ou à lista da área). */
export function ReadOnlyRedirect({ href, message = "Abrindo o CRM..." }: ReadOnlyRedirectProps) {
  const router = useRouter()
  const prefersReducedMotion = useReducedMotion()

  useEffect(() => {
    router.replace(href)
  }, [href, router])

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="read-only-redirect"
      data-href={href}
      className="flex min-h-[60vh] h-full w-full flex-1 items-center justify-center bg-background"
    >
      <motion.div
        className="flex max-w-md flex-col items-center gap-4 p-6 text-center"
        initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : {
                duration: 0.22,
                ease: [0.16, 1, 0.3, 1],
              }
        }
      >
        <Loader2
          className="size-10 animate-spin text-primary motion-reduce:animate-none"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-1.5">
          <p className="text-base font-medium text-foreground">{message}</p>
          <p className="text-sm text-muted-foreground">
            Redirecionando para a área disponível.
          </p>
        </div>
      </motion.div>
    </div>
  )
}
