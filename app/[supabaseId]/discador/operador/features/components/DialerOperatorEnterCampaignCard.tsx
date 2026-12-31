"use client"

import { useState } from "react"
import { LogIn, Radio } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/reui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import { useDialerOperatorContext } from "../context/DialerOperatorContext"

export function DialerOperatorEnterCampaignCard() {
  const { session, isSubmitting, loginCampaign } = useDialerOperatorContext()
  const campaigns = session?.campaigns ?? []
  const firstActive = campaigns.find((c) => !c.paused) ?? campaigns[0]
  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    firstActive ? String(firstActive.id) : "",
  )
  const [mode, setMode] = useState<"dialer" | "manual">("dialer")

  const effectiveCampaignId = selectedCampaignId || (firstActive ? String(firstActive.id) : "")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!effectiveCampaignId) return
    await loginCampaign(Number(effectiveCampaignId), mode)
  }

  return (
    <div className="flex min-h-[420px] items-center justify-center py-8">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm"
      >
        <div className="flex items-center gap-2 border-b border-border pb-4">
          <Radio className="size-4 text-primary" />
          <h2 className="text-base font-semibold">Entrar na campanha</h2>
        </div>

        <div className="mt-5 flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="dialer-enter-campaign">Campanha</FieldLabel>
              <Select
                value={effectiveCampaignId}
                onValueChange={setSelectedCampaignId}
                disabled={!session?.canSelectCampaign || campaigns.length === 0}
              >
                <SelectTrigger id="dialer-enter-campaign" className="min-h-11">
                  <SelectValue placeholder="Nenhuma campanha vinculada" />
                </SelectTrigger>
                <SelectContent>
                  {campaigns.map((campaign) => (
                    <SelectItem
                      key={campaign.id}
                      value={String(campaign.id)}
                      disabled={campaign.paused}
                    >
                      {campaign.name}
                      {campaign.paused ? " (pausada)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="dialer-enter-mode">Modo</FieldLabel>
              <Select
                value={mode}
                onValueChange={(value) => setMode(value as "dialer" | "manual")}
              >
                <SelectTrigger id="dialer-enter-mode" className="min-h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="dialer">Discador</SelectItem>
                  <SelectItem value="manual">Manual</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>

          <Button
            type="submit"
            className="min-h-11 w-full gap-2"
            disabled={isSubmitting || !effectiveCampaignId}
          >
            <LogIn className="size-4" />
            Entrar
          </Button>

          <p className="text-xs text-muted-foreground">
            A discadora conecta automaticamente o seu ramal de áudio para iniciar o atendimento.
          </p>
        </div>
      </form>
    </div>
  )
}
