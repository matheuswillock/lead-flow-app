"use client"

import type { LucideIcon } from "lucide-react"
import { ChevronDown, Link2, Pencil, UserPlus } from "lucide-react"
import { Button } from "@/components/reui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/reui/dropdown-menu"

type MenuOptionProps = { icon: LucideIcon; title: string; description: string; onSelect: () => void }

function MenuOption({ icon: Icon, title, description, onSelect }: MenuOptionProps) {
  return (
    <DropdownMenuItem onSelect={onSelect} className="items-start gap-3 px-3 py-2.5">
      <Icon className="mt-0.5" aria-hidden />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{title}</span>
        <span className="text-muted-foreground">{description}</span>
      </span>
    </DropdownMenuItem>
  )
}

export function AddUserMenu({ onInvite, onCreate }: { onInvite: () => void; onCreate: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" className="w-full sm:w-auto">
          <UserPlus data-icon="inline-start" />
          Adicionar usuário
          <ChevronDown data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
        <MenuOption
          icon={Link2}
          title="Enviar link de cadastro"
          description="A pessoa preenche os próprios dados e você aprova."
          onSelect={onInvite}
        />
        <MenuOption
          icon={Pencil}
          title="Preencher manualmente"
          description="Você informa os dados da pessoa."
          onSelect={onCreate}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
