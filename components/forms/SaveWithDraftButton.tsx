"use client";

import { FilePen, Loader2 } from "lucide-react";

import { Button } from "@/components/reui/button";
import { cn } from "@/lib/utils";

export interface SaveWithDraftButtonProps {
  isLoading?: boolean;
  isSaveDisabled?: boolean;
  isDraftDisabled?: boolean;
  showDraftOption?: boolean;
  saveLabel?: string;
  draftLabel?: string;
  loadingLabel?: string;
  onSaveFull: () => void;
  onSaveDraft: () => void;
  className?: string;
}

export function SaveWithDraftButton({
  isLoading = false,
  isSaveDisabled = false,
  isDraftDisabled = false,
  showDraftOption = true,
  saveLabel = "Salvar",
  draftLabel = "Salvar rascunho",
  loadingLabel = "Salvando...",
  onSaveFull,
  onSaveDraft,
  className,
}: SaveWithDraftButtonProps) {
  const saveDisabled = isSaveDisabled || isLoading;
  const draftDisabled = isDraftDisabled || isLoading;

  if (!showDraftOption) {
    return (
      <Button
        type="button"
        className={cn("min-h-11 sm:min-h-9", className)}
        disabled={saveDisabled}
        onClick={onSaveFull}
      >
        {isLoading && <Loader2 className="animate-spin" data-icon="inline-start" />}
        {isLoading ? loadingLabel : saveLabel}
      </Button>
    );
  }

  return (
    <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:items-center", className)}>
      <Button
        type="button"
        variant="outline"
        className="min-h-11 sm:min-h-9"
        disabled={draftDisabled}
        onClick={onSaveDraft}
      >
        {isLoading ? (
          <Loader2 className="animate-spin" data-icon="inline-start" />
        ) : (
          <FilePen data-icon="inline-start" />
        )}
        {draftLabel}
      </Button>
      <Button
        type="button"
        className="min-h-11 sm:min-h-9"
        disabled={saveDisabled}
        onClick={onSaveFull}
      >
        {isLoading && <Loader2 className="animate-spin" data-icon="inline-start" />}
        {isLoading ? loadingLabel : saveLabel}
      </Button>
    </div>
  );
}
