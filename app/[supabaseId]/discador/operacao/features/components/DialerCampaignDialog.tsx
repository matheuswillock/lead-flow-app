"use client"

import { useEffect, useState } from "react"
import type {
  DialerCampaign,
  DialerCreateCampaignInput,
  DialerUpdateCampaignInput,
} from "@/lib/dialer-provider/contracts"
import { Button } from "@/components/reui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"
import { Switch } from "@/components/reui/switch"

interface DialerCampaignDialogProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly editingCampaign: DialerCampaign | null
  readonly isSubmitting: boolean
  readonly onCreate: (input: DialerCreateCampaignInput) => Promise<boolean>
  readonly onUpdate: (campaignId: number, input: DialerUpdateCampaignInput) => Promise<boolean>
}

export function DialerCampaignDialog({
  open,
  onOpenChange,
  editingCampaign,
  isSubmitting,
  onCreate,
  onUpdate,
}: DialerCampaignDialogProps) {
  const [name, setName] = useState("")
  const [allowsManual, setAllowsManual] = useState(true)
  const [isPredictive, setIsPredictive] = useState(false)
  const [acwTimeout, setAcwTimeout] = useState("30")

  useEffect(() => {
    if (!open) return
    if (editingCampaign) {
      setName(editingCampaign.name)
      setAllowsManual(editingCampaign.allowsManual)
      setIsPredictive(editingCampaign.isPredictive)
      setAcwTimeout(
        editingCampaign.acwTimeout !== null ? String(editingCampaign.acwTimeout) : "30",
      )
    } else {
      setName("")
      setAllowsManual(true)
      setIsPredictive(false)
      setAcwTimeout("30")
    }
  }, [open, editingCampaign])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim()) return

    const parsedAcw = Number(acwTimeout)
    const normalizedAcw = Number.isFinite(parsedAcw) && parsedAcw >= 0 ? Math.round(parsedAcw) : 30

    const saved = editingCampaign
      ? await onUpdate(editingCampaign.id, {
          name: name.trim(),
          allowsManual,
          acwTimeout: normalizedAcw,
        })
      : await onCreate({
          name: name.trim(),
          allowsManual,
          isPredictive,
          acwTimeout: normalizedAcw,
        })

    if (saved) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editingCampaign ? `Editar campanha #${editingCampaign.id}` : "Nova campanha"}
          </DialogTitle>
          <DialogDescription>
            {editingCampaign
              ? "Atualize os parâmetros operacionais da campanha selecionada."
              : "Crie uma nova campanha vinculada automaticamente ao escopo deste time."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dialer-campaign-name">Nome da campanha</Label>
            <Input
              id="dialer-campaign-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Plano Saúde PME — SP"
              required
              className="min-h-11"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dialer-campaign-tpa">Tempo de pós-atendimento (TPA em segundos)</Label>
            <Input
              id="dialer-campaign-tpa"
              type="number"
              min={0}
              max={600}
              value={acwTimeout}
              onChange={(e) => setAcwTimeout(e.target.value)}
              className="min-h-11"
            />
          </div>

          <div className="flex items-center justify-between gap-3 border-y border-border py-3">
            <div className="flex flex-col">
              <Label htmlFor="dialer-campaign-manual" className="text-sm font-medium">
                Modo manual liberado
              </Label>
              <span className="text-xs text-muted-foreground">
                Permite discagem direta do card do lead e teclado manual.
              </span>
            </div>
            <Switch
              id="dialer-campaign-manual"
              checked={allowsManual}
              onCheckedChange={setAllowsManual}
            />
          </div>

          {!editingCampaign ? (
            <div className="flex items-center justify-between gap-3 pb-2">
              <div className="flex flex-col">
                <Label htmlFor="dialer-campaign-predictive" className="text-sm font-medium">
                  Discagem preditiva
                </Label>
                <span className="text-xs text-muted-foreground">
                  Habilita disparo automatizado em fila para operadores logados.
                </span>
              </div>
              <Switch
                id="dialer-campaign-predictive"
                checked={isPredictive}
                onCheckedChange={setIsPredictive}
              />
            </div>
          ) : null}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button type="submit" className="min-h-11" disabled={isSubmitting || !name.trim()}>
              {isSubmitting
                ? "Salvando..."
                : editingCampaign
                  ? "Salvar alterações"
                  : "Criar campanha"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
