"use client"

import { X } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/reui/avatar"
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/reui/combobox"
import { Item, ItemContent, ItemTitle } from "@/components/reui/item"
import { getInitials } from "./whatsAppMessageRules"

export interface WhatsAppOwnerOption {
  profileId: string
  fullName: string | null
  email?: string
  profileIconUrl: string | null
}

interface WhatsAppOwnerComboboxProps {
  label: string
  value: WhatsAppOwnerOption | null
  options: WhatsAppOwnerOption[]
  disabled?: boolean
  onChange: (profileId: string | null) => void
}

function ownerName(owner: WhatsAppOwnerOption): string {
  return owner.fullName || owner.email || "Sem nome"
}

function OwnerAvatar({ owner, className }: { owner: WhatsAppOwnerOption; className: string }) {
  return (
    <Avatar className={className}>
      {owner.profileIconUrl ? <AvatarImage src={owner.profileIconUrl} alt="" /> : null}
      <AvatarFallback className="text-[11px]">{getInitials(owner.fullName, "?")}</AvatarFallback>
    </Avatar>
  )
}

export function WhatsAppOwnerCombobox({
  label,
  value,
  options,
  disabled = false,
  onChange,
}: WhatsAppOwnerComboboxProps) {
  const anchor = useComboboxAnchor()

  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <Combobox
        items={options}
        value={value}
        onValueChange={(next: WhatsAppOwnerOption | null) => onChange(next?.profileId ?? null)}
        itemToStringValue={ownerName}
        itemToStringLabel={ownerName}
        isItemEqualToValue={(item: WhatsAppOwnerOption, selected: WhatsAppOwnerOption) =>
          item.profileId === selected.profileId
        }
        disabled={disabled}
      >
        <ComboboxChips
          ref={anchor}
          aria-label={label}
          className="min-h-8 flex-nowrap border-none bg-transparent p-0 shadow-none ring-0 focus-within:ring-0"
        >
          <ComboboxValue>
            {(selected: WhatsAppOwnerOption | null) =>
              selected ? (
                <ComboboxChip
                  showRemove={false}
                  className="h-7 rounded-full border bg-background py-0.5 pe-0.5 ps-1.5 shadow-xs [@media(pointer:coarse)]:h-11"
                >
                  <OwnerAvatar owner={selected} className="size-5" />
                  <span className="max-w-32 truncate">{ownerName(selected)}</span>
                  {disabled ? null : (
                    <button
                      type="button"
                      aria-label={`Remover ${label.toLowerCase()} ${ownerName(selected)}`}
                      onClick={() => onChange(null)}
                      className="flex size-5 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [@media(pointer:coarse)]:size-11"
                    >
                      <X aria-hidden="true" className="size-3" />
                    </button>
                  )}
                </ComboboxChip>
              ) : disabled ? (
                <span className="text-xs text-muted-foreground">Sem atribuição</span>
              ) : null
            }
          </ComboboxValue>
          {disabled || value ? null : (
            <ComboboxChipsInput
              aria-label={`Buscar ${label.toLowerCase()}`}
              placeholder="Sem atribuição"
              className="min-w-14 bg-transparent text-xs"
            />
          )}
        </ComboboxChips>
        <ComboboxContent anchor={anchor} className="w-max min-w-56 max-w-80">
          <ComboboxEmpty>Nenhum membro disponível para {label}.</ComboboxEmpty>
          <ComboboxList>
            {(owner: WhatsAppOwnerOption) => (
              <ComboboxItem key={owner.profileId} value={owner}>
                <Item size="xs" className="flex-row items-center gap-2 p-0">
                  <OwnerAvatar owner={owner} className="size-6 shrink-0" />
                  <ItemContent>
                    <ItemTitle className="whitespace-nowrap">{ownerName(owner)}</ItemTitle>
                  </ItemContent>
                </Item>
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  )
}
