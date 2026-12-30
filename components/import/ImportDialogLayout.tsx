"use client";

import type { ComponentProps } from "react";
import { DialogContent, DialogFooter } from "@/components/reui/dialog";
import { cn } from "@/lib/utils";

/** Casca dos modais de importação: as seções vão de ponta a ponta, separadas por divisórias. */
export function ImportDialogContent({ className, ...props }: ComponentProps<typeof DialogContent>) {
  return <DialogContent className={cn("gap-0 p-0 sm:max-w-2xl", className)} {...props} />;
}

export function ImportDialogBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="import-dialog-body"
      className={cn("min-h-0 flex-1 overflow-y-auto px-6 py-4", className)}
      {...props}
    />
  );
}

export function ImportDialogFooter({ className, ...props }: ComponentProps<typeof DialogFooter>) {
  return (
    <DialogFooter
      className={cn("shrink-0 gap-2 border-t border-border px-6 py-4 sm:space-x-0", className)}
      {...props}
    />
  );
}
