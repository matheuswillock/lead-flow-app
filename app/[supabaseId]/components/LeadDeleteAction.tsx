"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "@/components/smoothui/toast";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/reui/alert-dialog";
import { Button } from "@/components/reui/button";
import { leadDeleteDialogDescription } from "@/lib/leads/lead-deletion-copy";
import { refreshAfterLeadDeleted } from "@/lib/leads/lead-deletion-outcome";
import { leadDeletionService } from "./lead-deletion/leadDeletionService";

/**
 * "Excluir lead" dentro do lead aberto, com confirmação. Antes ficava escondido no menu "⋯" da
 * linha do funil; agora quem abre o lead encontra todas as ações nele.
 */
export function LeadDeleteAction({ leadId, leadName, supabaseId, teamId, onDeleted }: {
  leadId: string
  leadName: string
  supabaseId: string | null
  teamId: string | null
  onDeleted: () => Promise<void> | void
}) {
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const confirmDelete = async () => {
    setIsDeleting(true);
    try {
      const outcome = await leadDeletionService.deleteLead({ leadId, supabaseId, teamId });
      if (outcome.kind === "error") {
        toast.error(outcome.message);
        return;
      }
      setOpen(false);
      if (outcome.kind === "paused") {
        // Pausa ativa: o lead continua no funil e o aviso traz o horário de liberação.
        toast.warning(outcome.message);
        return;
      }
      toast.success("Lead excluído.");
      if (outcome.pauseNotice) toast.warning(outcome.pauseNotice);
      // O lead já foi excluído: falha ao atualizar a lista vira aviso, nunca "exclusão falhou".
      const refreshWarning = await refreshAfterLeadDeleted(onDeleted, (error) =>
        console.error("[LeadDeleteAction] Lead excluído, mas a atualização da lista falhou:", error),
      );
      if (refreshWarning) toast.warning(refreshWarning);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive max-lg:min-h-11"
        onClick={() => setOpen(true)}
      >
        <Trash2 data-icon="inline-start" aria-hidden />
        Excluir
      </Button>
      <AlertDialog open={open} onOpenChange={(next) => { if (!isDeleting) setOpen(next); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este lead?</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              {leadDeleteDialogDescription(leadName)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting} className="max-lg:min-h-11">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              className="max-lg:min-h-11"
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {isDeleting ? <Loader2 className="animate-spin" data-icon="inline-start" /> : null}
              Excluir lead
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
