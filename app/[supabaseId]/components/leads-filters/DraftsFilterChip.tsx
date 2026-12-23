"use client";

import { FilePen } from "lucide-react";

import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/reui/button";
import { cn } from "@/lib/utils";

interface DraftsFilterChipProps {
  active: boolean;
  count?: number;
  onToggle: (next: boolean) => void;
  className?: string;
}

export function DraftsFilterChip({
  active,
  count,
  onToggle,
  className,
}: DraftsFilterChipProps) {
  const hasCount = typeof count === "number" && count > 0;

  return (
    <Button
      type="button"
      variant={active ? "secondary" : "outline"}
      size="sm"
      aria-pressed={active}
      aria-label={
        hasCount
          ? `Filtrar rascunhos (${count} disponíveis)`
          : "Filtrar rascunhos"
      }
      onClick={() => onToggle(!active)}
      className={cn(
        "h-8 max-lg:h-11 gap-1.5",
        active
          ? "border border-primary/40 bg-primary/10 text-foreground hover:bg-primary/15"
          : "border-dashed",
        className
      )}
    >
      <FilePen data-icon="inline-start" />
      <span>Rascunhos</span>
      {hasCount ? (
        <Badge
          variant={active ? "default" : "secondary"}
          className="h-5 min-w-5 rounded-full px-1.5 text-[11px] font-semibold tabular-nums"
        >
          {count}
        </Badge>
      ) : null}
    </Button>
  );
}
