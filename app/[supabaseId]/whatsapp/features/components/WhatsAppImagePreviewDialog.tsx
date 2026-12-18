"use client"

import { Download } from "lucide-react"
import { Button } from "@/components/reui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"

interface WhatsAppImagePreviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  url: string
  name: string
  onDownload: () => void
}

export function WhatsAppImagePreviewDialog({
  open,
  onOpenChange,
  url,
  name,
  onDownload,
}: WhatsAppImagePreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-3 sm:max-w-[min(92vw,56rem)]">
        <DialogHeader>
          <DialogTitle className="truncate">{name}</DialogTitle>
          <DialogDescription className="sr-only">Prévia da imagem enviada na conversa</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[70vh] items-center justify-center overflow-hidden rounded-lg bg-muted">
          <img src={url} alt={name} className="max-h-[70vh] max-w-full object-contain" />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDownload}>
            <Download aria-hidden="true" />
            Baixar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
