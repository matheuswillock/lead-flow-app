"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/reui/avatar"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/reui/tooltip"
import { getInitials } from "@/lib/initials"

export type DeletedLeadPersonAvatarProps = {
  /** Função da pessoa no lead ("SDR", "Closer"). Aparece no nome acessível e na dica. */
  role: string
  name: string | null
  avatarUrl: string | null
}

/** Foto de SDR ou closer. O nome aparece ao passar o mouse, no foco do teclado e no toque. */
export function DeletedLeadPersonAvatar({ role, name, avatarUrl }: DeletedLeadPersonAvatarProps) {
  if (!name) {
    return (
      <span className="flex size-8 items-center justify-center text-sm text-muted-foreground">
        <span aria-hidden="true">—</span>
        <span className="sr-only">{`${role}: sem responsável`}</span>
      </span>
    )
  }
  const label = `${role}: ${name}`
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="inline-flex size-8 cursor-default items-center justify-center rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none max-lg:size-11"
        >
          <Avatar>
            {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
            <AvatarFallback className="text-xs font-medium">{getInitials(name)}</AvatarFallback>
          </Avatar>
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export type DeletedLeadPeopleProps = {
  sdrName: string | null
  sdrAvatarUrl: string | null
  closerName: string | null
  closerAvatarUrl: string | null
}

/** SDR e closer lado a lado, sempre nesta ordem. */
export function DeletedLeadPeople({ sdrName, sdrAvatarUrl, closerName, closerAvatarUrl }: DeletedLeadPeopleProps) {
  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex items-center gap-1">
        <DeletedLeadPersonAvatar role="SDR" name={sdrName} avatarUrl={sdrAvatarUrl} />
        <DeletedLeadPersonAvatar role="Closer" name={closerName} avatarUrl={closerAvatarUrl} />
      </div>
    </TooltipProvider>
  )
}

/** Foto e nome por extenso, para o painel e o card, onde há espaço. */
export function DeletedLeadPersonLine({ name, avatarUrl }: { name: string | null; avatarUrl: string | null }) {
  if (!name) return <>—</>
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar size="sm">
        {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
        <AvatarFallback>{getInitials(name)}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 break-words">{name}</span>
    </span>
  )
}
