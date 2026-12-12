"use client"

// Origem: ReUI c-dropdown-menu-9 (User profile dropdown menu), instalado via shadcn.
// Adaptado ao projeto: trigger e seções vindos de fora e API Radix (asChild em vez de render).

import type { ComponentType, ReactNode } from "react"
import Link from "next/link"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/reui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"

type MenuIcon = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>

export type UserProfileMenuItem =
  | { kind: "link"; label: string; icon: MenuIcon; href: string }
  | { kind: "action"; label: string; icon: MenuIcon; onSelect: () => void; destructive?: boolean; disabled?: boolean }

export type UserProfileMenuProps = {
  trigger: ReactNode
  user: { name: string; email: string; avatarUrl: string; initials: string }
  sections: UserProfileMenuItem[][]
  side?: "right" | "bottom"
}

export function UserProfileMenu({ trigger, user, sections, side = "right" }: UserProfileMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" side={side} align="end" sideOffset={8}>
        <DropdownMenuLabel className="flex items-center gap-2 py-2 font-normal">
          <Avatar className="size-8">
            <AvatarImage src={user.avatarUrl} alt={user.name} />
            <AvatarFallback>{user.initials}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-foreground text-sm font-medium">{user.name}</span>
            <span className="text-muted-foreground text-xs font-normal">{user.email}</span>
          </div>
        </DropdownMenuLabel>
        {sections.map((items, sectionIndex) => (
          <div key={sectionIndex}>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {items.map((item) => {
                const Icon = item.icon
                if (item.kind === "link") {
                  return (
                    <DropdownMenuItem key={item.label} asChild>
                      <Link href={item.href} className="flex w-full items-center gap-2">
                        <Icon aria-hidden="true" />
                        {item.label}
                      </Link>
                    </DropdownMenuItem>
                  )
                }
                return (
                  <DropdownMenuItem
                    key={item.label}
                    disabled={item.disabled}
                    variant={item.destructive ? "destructive" : "default"}
                    onSelect={item.onSelect}
                  >
                    <Icon aria-hidden="true" />
                    {item.label}
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuGroup>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
