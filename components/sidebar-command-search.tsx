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
} from "@/components/ui/command";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buscar opção no menu lateral"
        className={cn(
          "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-sidebar-border bg-sidebar-accent/40 px-2.5 text-xs text-sidebar-foreground/70 transition-colors",
          "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        )}
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="size-3.5 shrink-0" />
          <span className="truncate">Buscar funcionalidade...</span>
        </span>
        <KbdGroup className="shrink-0">
          <Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </button>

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
                      <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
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
