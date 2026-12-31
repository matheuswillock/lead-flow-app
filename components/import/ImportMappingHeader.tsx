"use client";

import { cn } from "@/lib/utils";

interface ImportMappingHeaderProps {
  left: string;
  right: string;
  /**
   * Cabeçalho do mapeamento de campos: fixa no topo da área rolável e alinha o título da direita
   * ao início do seletor. Deve ficar dentro do mesmo `FieldGroup` das linhas.
   */
  sticky?: boolean;
}

export function ImportMappingHeader({ left, right, sticky }: ImportMappingHeaderProps) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground",
        sticky && "sticky -top-4 z-10 -mx-6 -mt-4 border-b border-border bg-background px-6 py-2.5"
      )}
    >
      <span>{left}</span>
      <span className={cn(sticky && "@md/field-group:w-58 @md/field-group:shrink-0")}>{right}</span>
    </div>
  );
}
