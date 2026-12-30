"use client";

import type { ComponentProps } from "react";
import { Field } from "@/components/reui/field";
import { cn } from "@/lib/utils";

interface ImportMappingRowProps extends Omit<ComponentProps<typeof Field>, "orientation"> {
  isMapped: boolean;
}

/**
 * Linha de mapeamento. O destaque de "mapeado" encosta na borda do modal, por isso o
 * deslocamento acompanha o `px-6` de `ImportDialogBody`.
 */
export function ImportMappingRow({ isMapped, className, ...props }: ImportMappingRowProps) {
  return (
    <Field
      orientation="responsive"
      data-mapped={isMapped}
      className={cn(
        "relative border-b border-border py-4 last:border-b-0",
        "before:absolute before:inset-y-0 before:-left-6 before:w-[3px] before:rounded-r-sm before:bg-primary before:transition-opacity",
        isMapped ? "before:opacity-100" : "before:opacity-0",
        className
      )}
      {...props}
    />
  );
}
