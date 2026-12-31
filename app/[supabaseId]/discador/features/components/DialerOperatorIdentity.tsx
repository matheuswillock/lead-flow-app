"use client"

import { Avatar, AvatarFallback } from "@/components/reui/avatar"

interface DialerOperatorIdentityProps {
  readonly name: string
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "OP"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase()
}

export function DialerOperatorIdentity({ name }: DialerOperatorIdentityProps) {
  return (
    <div className="inline-flex items-center justify-center gap-2.5">
      <Avatar size="sm">
        <AvatarFallback className="bg-primary/10 text-primary font-semibold">
          {getInitials(name)}
        </AvatarFallback>
      </Avatar>
      <span className="font-medium text-foreground">{name}</span>
    </div>
  )
}
