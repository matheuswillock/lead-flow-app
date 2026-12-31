"use client"

import { X } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/reui/dialog"
import { cn } from "@/lib/utils"

type DirectoryDialogProps = {
  title: string
  description?: string
  onClose: () => void
  /** Gravando: não deixa fechar no meio. */
  isBusy?: boolean
  /** Fila de abas entre o título e o corpo. */
  tabs?: React.ReactNode
  className?: string
  footer?: React.ReactNode
  children: React.ReactNode
}

/** Diálogo da tela: título fixo, corpo com uma única rolagem e botões sempre visíveis. */
export function DirectoryDialog({ title, description, onClose, isBusy, tabs, className, footer, children }: DirectoryDialogProps) {
  return (
    <Dialog open onOpenChange={(open) => !open && !isBusy && onClose()}>
      <DialogContent
        hideClose
        className={cn("max-h-[90dvh] max-w-[calc(100vw-2rem)] gap-0 p-0 sm:max-w-xl", className)}
        {...(description ? {} : { "aria-describedby": undefined })}
      >
        <DialogHeader className={cn("flex-row items-start justify-between gap-4 space-y-0 px-5 py-4 text-left sm:px-6", !tabs && "border-b")}>
          <div className="flex min-w-0 flex-col gap-1.5 py-1">
            <DialogTitle className="leading-snug break-words">{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </div>
          <DialogClose asChild>
            <Button type="button" variant="ghost" size="icon" aria-label="Fechar" className="-mr-2" disabled={isBusy}>
              <X />
            </Button>
          </DialogClose>
        </DialogHeader>
        {tabs}
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-6 sm:px-6">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t px-5 py-4 sm:px-6">{footer}</div>}
      </DialogContent>
    </Dialog>
  )
}

/** No celular a ação principal ocupa a linha de cima; no computador fica à direita. */
export function DialogPrimaryButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  return <Button type="button" className={cn("order-first basis-full sm:order-none sm:basis-auto", className)} {...props} />
}

export function DialogSecondaryButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  return <Button type="button" variant="outline" className={cn("flex-1 sm:flex-none", className)} {...props} />
}

/** Ação que abre uma confirmação: discreta e longe do botão principal. */
export function DialogDangerButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="outline"
      className={cn("flex-1 text-destructive hover:text-destructive sm:mr-auto sm:flex-none", className)}
      {...props}
    />
  )
}

type ConfirmStepProps = {
  title: string
  confirmLabel: string
  cancelLabel?: string
  isBusy: boolean
  onCancel: () => void
  onConfirm: () => void
  children: React.ReactNode
}

export function ConfirmDialog({ title, confirmLabel, cancelLabel = "Voltar", isBusy, onCancel, onConfirm, children }: ConfirmStepProps) {
  return (
    <DirectoryDialog
      title={title}
      onClose={onCancel}
      isBusy={isBusy}
      footer={
        <>
          <DialogSecondaryButton onClick={onCancel} disabled={isBusy}>
            {cancelLabel}
          </DialogSecondaryButton>
          <DialogPrimaryButton variant="destructive" onClick={onConfirm} disabled={isBusy}>
            {confirmLabel}
          </DialogPrimaryButton>
        </>
      }
    >
      <p className="text-sm">{children}</p>
    </DirectoryDialog>
  )
}
