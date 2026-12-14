"use client"

import Link, { useLinkStatus } from "next/link"
import { Loader2, LogIn } from "lucide-react"

function LandingSignInLinkContent() {
  const { pending } = useLinkStatus()

  return (
    <span className="inline-flex items-center gap-2" aria-busy={pending || undefined}>
      {pending ? (
        <Loader2 className="size-4 animate-spin" aria-hidden />
      ) : (
        <LogIn className="size-4" aria-hidden />
      )}
      <span>{pending ? "Entrando..." : "Entrar"}</span>
    </span>
  )
}

type LandingSignInLinkProps = {
  className?: string
  ariaLabel?: string
  onClick?: () => void
}

export function LandingSignInLink({
  className,
  ariaLabel = "Entrar na conta",
  onClick,
}: LandingSignInLinkProps) {
  return (
    <Link href="/sign-in" className={className} aria-label={ariaLabel} onClick={onClick}>
      <LandingSignInLinkContent />
    </Link>
  )
}
