"use client"

import { useEffect, useState } from "react"
import type { DialerRadarRulesConfig } from "@/app/api/services/dialer/IDialerRadarEvaluatorService"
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

interface DialerRadarRulesDialogProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly initialRules: DialerRadarRulesConfig
  readonly isSaving: boolean
  readonly onSave: (rules: DialerRadarRulesConfig) => Promise<boolean>
}

const RULE_FIELDS: ReadonlyArray<{
  readonly key: keyof DialerRadarRulesConfig
  readonly label: string
  readonly step?: string
}> = [
  { key: "minDailyHours", label: "1. Horas mínimas faladas/dia", step: "0.5" },
  { key: "dailyConversionTarget", label: "2. Meta diária de conversões" },
  { key: "maxPauseMinutesPerDay", label: "3. Limite de pausa (min/dia)" },
  { key: "minTmaSeconds", label: "4. TMA mínimo (segundos)" },
  { key: "maxTmaSeconds", label: "5. TMA máximo (segundos)" },
  { key: "minConnectionRatePct", label: "6. Taxa mínima de conexão (%)" },
  { key: "minDmcRatePct", label: "7. Taxa mínima de DMC (%)" },
  { key: "minConversionOnDmcPct", label: "8. Conversão sobre DMC (%)" },
  { key: "minDailyCalls", label: "9. Ligações mínimas/dia" },
  { key: "maxIdleMinutesContinuous", label: "10. Máximo ocioso contínuo (min)" },
  { key: "maxAcwSecondsAvg", label: "11. TPA médio máximo (segundos)" },
  { key: "maxManualSharePct", label: "12. Participação máxima manual (%)" },
  { key: "maxOfflineSharePct", label: "13. Participação máxima offline (%)" },
  { key: "minDmcPerHour", label: "14. Mínimo de DMC por hora", step: "0.5" },
  { key: "minConnectedCallsPerDay", label: "15. Mínimo de atendidas/dia" },
]

export function DialerRadarRulesDialog({
  open,
  onOpenChange,
  initialRules,
  isSaving,
  onSave,
}: DialerRadarRulesDialogProps) {
  const [draft, setDraft] = useState<DialerRadarRulesConfig>(initialRules)

  useEffect(() => {
    if (open) setDraft(initialRules)
  }, [open, initialRules])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    const saved = await onSave(draft)
    if (saved) {
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Configurar regras do Radar (15 critérios)</DialogTitle>
          <DialogDescription>
            Ajuste os limiares aplicados automaticamente à operação da discadora do time.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {RULE_FIELDS.map((field) => (
              <div key={field.key} className="flex flex-col gap-1.5">
                <Label htmlFor={`radar-rule-${field.key}`} className="text-xs font-medium">
                  {field.label}
                </Label>
                <Input
                  id={`radar-rule-${field.key}`}
                  type="number"
                  min={0}
                  step={field.step ?? "1"}
                  value={draft[field.key]}
                  onChange={(e) => {
                    const numeric = Number(e.target.value)
                    setDraft((prev) => ({
                      ...prev,
                      [field.key]: Number.isFinite(numeric) ? numeric : 0,
                    }))
                  }}
                  className="min-h-11"
                />
              </div>
            ))}
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancelar
            </Button>
            <Button type="submit" className="min-h-11" disabled={isSaving}>
              {isSaving ? "Salvando..." : "Salvar regras"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
