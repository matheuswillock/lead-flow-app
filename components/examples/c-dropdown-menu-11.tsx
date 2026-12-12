"use client"

// Origem: ReUI c-dropdown-menu-11 (Notifications dropdown menu), instalado via shadcn.
// Adaptado ao projeto: dados vindos do NotificationsContext e API Radix (asChild em vez de render).

import Link from "next/link"
import { BellIcon } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Avatar, AvatarFallback } from "@/components/reui/avatar"
import { Button } from "@/components/reui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"

export type NotificationFeedItem = {
  id: string
  message: string
  time: string
  unread: boolean
}

type NotificationsDropdownProps = {
  items: NotificationFeedItem[]
  unreadCount: number
  onMarkAllAsRead: () => void
  viewAllHref: string
}

export function NotificationsDropdown({ items, unreadCount, onMarkAllAsRead, viewAllHref }: NotificationsDropdownProps) {
  const unreadLabel = unreadCount > 99 ? "99+" : String(unreadCount)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" className="relative max-sm:size-11" aria-label="Notificações">
          <BellIcon aria-hidden="true" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              size="sm"
              className="absolute -top-1.5 -right-2 rounded-full px-1"
              aria-hidden="true"
            >
              {unreadLabel}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80" align="end" sideOffset={8}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between">
            <span>Notificações</span>
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={onMarkAllAsRead}
              className="text-foreground text-xs font-normal underline-offset-2 hover:underline disabled:pointer-events-none disabled:opacity-50"
            >
              Marcar todas como lidas
            </button>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {items.length === 0 ? (
              <p className="text-muted-foreground px-2 py-3 text-center text-sm">Nenhuma notificação</p>
            ) : (
              items.map((item) => (
                <DropdownMenuItem key={item.id} asChild className="flex items-start gap-2 py-1">
                  <Link href={viewAllHref}>
                    <Avatar className="mt-0.5 size-6 shrink-0">
                      <AvatarFallback>
                        <BellIcon className="size-3" aria-hidden="true" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex flex-1 flex-col gap-px">
                      <p className="leading-snug">{item.message}</p>
                      <span className="text-muted-foreground">{item.time}</span>
                    </div>
                    {item.unread && <span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />}
                  </Link>
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild className="justify-center">
            <Link href={viewAllHref}>Ver todas as notificações</Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
