import type { ReactNode, Ref } from "react"
import Link from "next/link"
import { ExternalLink, type LucideIcon } from "lucide-react"
import type { LeadActivityResponseDTO } from "@/app/api/v1/leads/DTO/leadResponseDTO"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/reui/avatar"
import { formatIntimezone } from "@/lib/dates"
import { formatActivityAuthorName } from "@/lib/lead-activities/formatActivityAuthorName"
import { STUDIO_ACTIVITY_AUTHOR } from "@/lib/studio-feed-identity"
import { cn } from "@/lib/utils"
import { resolveActivityKind, type ActivityLink } from "./activityKinds"
import { renderActivityMentions } from "./ActivityMentions"

type ActivityAuthor = LeadActivityResponseDTO["author"]

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/)
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : ""
  return (words[0].charAt(0) + last).toUpperCase()
}

/** "Corretor Studio" é o nome do sistema, não de uma pessoa: aparece inteiro. */
function shortAuthorName(author: ActivityAuthor): string {
  const fullName = author?.fullName?.trim()
  if (!author || fullName === STUDIO_ACTIVITY_AUTHOR.fullName) return formatActivityAuthorName(author)
  const shortName = fullName ? fullName.split(/\s+/)[0] : author.email.split("@")[0]
  return formatActivityAuthorName({ fullName: shortName, email: author.email })
}

function formatDate(value: string, timezone: string): string {
  try {
    return formatIntimezone(new Date(value), "dd/MM/yy HH:mm", timezone)
  } catch {
    return value
  }
}

function avatarUrlOf(author: ActivityAuthor): string {
  return author?.avatarUrl || `https://avatar.vercel.sh/${author?.email || "guest"}.png`
}

function ActivityHeader(props: { author: ActivityAuthor; date: string; label: string; icon: LucideIcon }) {
  const { author, date, label, icon: Icon } = props
  const fullName = formatActivityAuthorName(author)
  const shortName = shortAuthorName(author)
  return (
    <div data-activity-part="header" className="flex items-center justify-between gap-3 whitespace-nowrap">
      <div className="flex min-w-0 items-center gap-2.5" title={fullName}>
        <Avatar aria-hidden>
          <AvatarImage src={avatarUrlOf(author)} alt="" />
          <AvatarFallback className="text-xs">{initialsOf(author?.fullName || author?.email || "Sistema")}</AvatarFallback>
        </Avatar>
        <span className="truncate text-[13px] font-semibold" aria-hidden={shortName !== fullName}>
          {shortName}
        </span>
        {shortName !== fullName && <span className="sr-only">{fullName}</span>}
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{date}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-4 text-primary" aria-hidden />
        <span>{label}</span>
      </div>
    </div>
  )
}

function ActivityTitle({ children }: { children: ReactNode }) {
  return (
    <p data-activity-part="title" className="mt-4 font-[Poppins,sans-serif] text-base leading-snug font-semibold break-words">
      {children}
    </p>
  )
}

function ActivityDescription({ isFirst, children }: { isFirst: boolean; children: ReactNode }) {
  return (
    <p data-activity-part="description" className={cn("text-sm leading-relaxed whitespace-pre-line wrap-anywhere", isFirst ? "mt-4" : "mt-2")}>
      {children}
    </p>
  )
}

function ActivityContent({ items }: { items: ReactNode[] }) {
  return (
    <ul data-activity-part="content" className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-muted-foreground">
      {items.map((item, index) => (
        <li key={index} className="wrap-anywhere">
          {item}
        </li>
      ))}
    </ul>
  )
}

function ActivityLinks({ links }: { links: ActivityLink[] }) {
  return (
    <div data-activity-part="links" className="mt-4 flex flex-wrap gap-x-5 gap-y-1">
      {links.map(({ label, href, isExternal }) => (
        <Link
          key={href}
          href={href}
          {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="inline-flex items-center gap-1.5 rounded-sm text-[13px] font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-lg:min-h-11"
        >
          {label}
          {isExternal && <ExternalLink className="size-3.5" aria-label="abre em nova aba" />}
        </Link>
      ))}
    </div>
  )
}

type ActivityCardProps = {
  activity: LeadActivityResponseDTO
  timezone: string
  /** Vazio quando não há conta aberta: os links internos somem. */
  supabaseId: string
  mentionRegex?: RegExp | null
  isHighlighted?: boolean
  footer?: ReactNode
  ref?: Ref<HTMLDivElement>
}

/**
 * Cartão padrão de qualquer atividade, na ordem: cabeçalho, título, descrição, conteúdo, links e
 * reações. O tipo só informa os dados, em `activityKinds`.
 */
export function ActivityCard(props: ActivityCardProps) {
  const { activity, timezone, supabaseId, mentionRegex = null, isHighlighted, footer, ref } = props
  const kind = resolveActivityKind(activity)
  const { title, description, content = [], links = [] } = kind.describe(activity, { supabaseId })
  return (
    <div
      ref={ref}
      data-activity-card
      className={cn(
        "w-full rounded-xl border bg-card p-4 font-[Inter,sans-serif] text-foreground transition-colors sm:p-5",
        isHighlighted && "border-primary bg-primary/5"
      )}
    >
      <ActivityHeader author={activity.author} date={formatDate(activity.createdAt, timezone)} label={kind.label} icon={kind.icon} />
      {title && <ActivityTitle>{renderActivityMentions(title, mentionRegex)}</ActivityTitle>}
      {description && (
        <ActivityDescription isFirst={!title}>{renderActivityMentions(description, mentionRegex)}</ActivityDescription>
      )}
      {content.length > 0 && <ActivityContent items={content} />}
      {links.length > 0 && <ActivityLinks links={links} />}
      {footer && (
        <div data-activity-part="footer" className="mt-4 empty:hidden">
          {footer}
        </div>
      )}
    </div>
  )
}
