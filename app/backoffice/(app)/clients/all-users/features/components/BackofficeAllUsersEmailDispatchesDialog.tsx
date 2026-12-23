"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { BackofficeEmailDispatchesPanel } from "@/app/backoffice/(app)/clients/shared/email-dispatches/components/BackofficeEmailDispatchesPanel"
import { useBackofficeAllUsers } from "../context/BackofficeAllUsersContext"

export function BackofficeAllUsersEmailDispatchesDialog() {
  const {
    emailDispatchTarget,
    emailDispatchDialogOpen,
    closeEmailDispatchesDialog,
  } = useBackofficeAllUsers()

  return (
    <Dialog
      open={emailDispatchDialogOpen}
      onOpenChange={(open) => (!open ? closeEmailDispatchesDialog() : null)}
    >
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-6xl">
        <DialogHeader>
          <DialogTitle>E-mails disparados</DialogTitle>
          <DialogDescription>
            {emailDispatchTarget
              ? `Histórico de e-mails enviados para ${emailDispatchTarget.fullName || emailDispatchTarget.email}.`
              : "Histórico de e-mails enviados para o usuário."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-1 flex-col overflow-y-auto py-2">
          <BackofficeEmailDispatchesPanel
            scope={
              emailDispatchTarget
                ? { kind: "profile", profileId: emailDispatchTarget.id }
                : null
            }
            enabled={emailDispatchDialogOpen && Boolean(emailDispatchTarget)}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
