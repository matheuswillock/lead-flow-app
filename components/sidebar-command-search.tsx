"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/reui/command";
import { Kbd, KbdGroup } from "@/components/reui/kbd";
import {
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/reui/sidebar";
import { cn } from "@/lib/utils";

export type SidebarSearchEntry = {
  id: string;
  group: string;
  title: string;
  url?: string;
  icon: ComponentType<{ className?: string }>;
  badgeLabel?: string;
  keywords?: string[];
  onSelect?: () => void;
};

interface SidebarCommandSearchProps {
  entries: SidebarSearchEntry[];
}

export function SidebarCommandSearch({ entries }: SidebarCommandSearchProps) {
  const [open, setOpen] = useState(false);
  const [isMac, setIsMac] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsMac(/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent));
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((previous) => !previous);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const groupedEntries = entries.reduce<Record<string, SidebarSearchEntry[]>>((acc, entry) => {
    if (!acc[entry.group]) {
      acc[entry.group] = [];
    }
    acc[entry.group].push(entry);
    return acc;
  }, {});

  const handleSelect = (entry: SidebarSearchEntry) => {
    setOpen(false);
    if (entry.onSelect) {
      entry.onSelect();
      return;
    }
    if (entry.url) {
      router.push(entry.url);
    }
  };

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            type="button"
            onClick={() => setOpen(true)}
            tooltip={`Buscar funcionalidade (${isMac ? "⌘K" : "Ctrl+K"})`}
            aria-label="Buscar opção no menu lateral"
            className={cn(
              "h-9 border border-sidebar-border bg-sidebar-accent/40 pr-16 text-xs text-sidebar-foreground/70",
              "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              "group-data-[collapsible=icon]:border-transparent group-data-[collapsible=icon]:bg-transparent"
            )}
          >
            <Search className="size-4 shrink-0" />
            <span>Buscar no menu...</span>
          </SidebarMenuButton>
          <SidebarMenuBadge className="top-2 right-2 h-5 px-0">
            <KbdGroup className="shrink-0">
              <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
              <Kbd>K</Kbd>
            </KbdGroup>
          </SidebarMenuBadge>
        </SidebarMenuItem>
      </SidebarMenu>

      <CommandDialog open={open} onOpenChange={setOpen} title="Buscar no menu">
        <CommandInput placeholder="Digite uma página ou funcionalidade..." />
        <CommandList>
          <CommandEmpty>Nenhuma funcionalidade encontrada.</CommandEmpty>
          {Object.entries(groupedEntries).map(([groupName, groupItems]) => (
            <CommandGroup key={groupName} heading={groupName}>
              {groupItems.map((entry) => {
                const Icon = entry.icon;
                return (
                  <CommandItem
                    key={entry.id}
                    value={`${entry.group} ${entry.title} ${(entry.keywords ?? []).join(" ")}`}
                    onSelect={() => handleSelect(entry)}
                    className="flex min-h-11 items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span>{entry.title}</span>
                    </span>
                    {entry.badgeLabel ? (
                      <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {entry.badgeLabel}
                      </span>
                    ) : null}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}
