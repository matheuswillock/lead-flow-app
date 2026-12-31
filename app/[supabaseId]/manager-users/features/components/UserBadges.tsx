import { Avatar, AvatarFallback, AvatarImage } from "@/components/reui/avatar"
import { Badge } from "@/components/reui/badge"
import { Skeleton } from "@/components/reui/skeleton"
import type { DirectoryUser } from "@/lib/teams/team-directory"
import { FUNCTION_LABELS } from "../utils/accessLabels"
import { initialsOf } from "../utils/directoryFormat"
import { SITUATION_LABELS, unique, type UserSituation } from "../utils/directoryUsers"
import { LevelBadge, ToneDot } from "./StatusBadges"

export function PersonAvatar({ name, imageUrl }: { name: string; imageUrl?: string | null }) {
  return (
    <Avatar size="lg" aria-hidden>
      {imageUrl && <AvatarImage src={imageUrl} alt="" />}
      <AvatarFallback>{initialsOf(name)}</AvatarFallback>
    </Avatar>
  )
}

/** Níveis e funções da pessoa nos times visíveis, sem repetir. */
export function AccessBadges({ user }: { user: DirectoryUser }) {
  if (user.isMaster) return <LevelBadge level="master" />
  if (user.memberships.length === 0) return <span className="text-sm text-muted-foreground">Sem time</span>
  const levels = unique(user.memberships.map((membership) => membership.role))
  const functions = unique(user.memberships.flatMap((membership) => membership.functions))
  return (
    <>
      {levels.map((level) => (
        <LevelBadge key={level} level={level} />
      ))}
      {functions.map((fn) => (
        <Badge key={fn} variant="outline" radius="full">
          {FUNCTION_LABELS[fn].label}
        </Badge>
      ))}
    </>
  )
}

/** Ponto e texto, sem etiqueta, para não competir com o nível de acesso. `null` = carregando; `undefined` = indisponível. */
export function SituationLabel({ situation }: { situation: UserSituation | null | undefined }) {
  if (situation === null) return <Skeleton className="h-5 w-16" />
  if (situation === undefined) return <span className="text-sm text-muted-foreground">—</span>
  const { tone, label } = SITUATION_LABELS[situation]
  return (
    <span className="inline-flex items-center gap-2 text-sm whitespace-nowrap">
      <ToneDot tone={tone} />
      {label}
    </span>
  )
}
