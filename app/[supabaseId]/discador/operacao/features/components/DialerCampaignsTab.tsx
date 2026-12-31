"use client"

import { useState } from "react"
import { Pause, Pencil, Play, Plus, Radio, Search } from "lucide-react"
import type {
  DialerCampaign,
  DialerCreateCampaignInput,
  DialerUpdateCampaignInput,
} from "@/lib/dialer-provider/contracts"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import { Input } from "@/components/reui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/reui/tooltip"
import { DialerCampaignDialog } from "./DialerCampaignDialog"

interface DialerCampaignsTabProps {
  readonly campaigns: readonly DialerCampaign[]
  readonly canManageCampaigns: boolean
  readonly isMutating: boolean
  readonly onCreateCampaign: (input: DialerCreateCampaignInput) => Promise<boolean>
  readonly onUpdateCampaign: (
    campaignId: number,
    input: DialerUpdateCampaignInput,
  ) => Promise<boolean>
}

export function DialerCampaignsTab({
  campaigns,
  canManageCampaigns,
  isMutating,
  onCreateCampaign,
  onUpdateCampaign,
}: DialerCampaignsTabProps) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingCampaign, setEditingCampaign] = useState<DialerCampaign | null>(null)
  const [search, setSearch] = useState("")

  const filteredCampaigns = search.trim()
    ? campaigns.filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase()))
    : campaigns

  const openCreate = () => {
    setEditingCampaign(null)
    setDialogOpen(true)
  }

  const openEdit = (campaign: DialerCampaign) => {
    setEditingCampaign(campaign)
    setDialogOpen(true)
  }

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar campanha"
              className="min-h-10 pl-9"
            />
          </div>
          <span className="text-xs text-muted-foreground">
            {filteredCampaigns.length} campanha(s) vinculada(s) ao time
          </span>
        </div>
        {canManageCampaigns ? (
          <Button type="button" className="min-h-11 gap-2" onClick={openCreate}>
            <Plus className="size-4" />
            Nova campanha
          </Button>
        ) : null}
      </div>

      {filteredCampaigns.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Radio className="size-5" />
            </EmptyMedia>
            <EmptyTitle>Nenhuma campanha autorizada</EmptyTitle>
            <EmptyDescription>
              Nenhuma campanha da discadora está vinculada à configuração deste time no momento.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-center align-middle">Campanha</TableHead>
              <TableHead className="text-center align-middle">Status</TableHead>
              <TableHead className="text-center align-middle">Modo manual</TableHead>
              <TableHead className="text-center align-middle">Estratégia</TableHead>
              <TableHead className="text-center align-middle">TPA</TableHead>
              {canManageCampaigns ? (
                <TableHead className="text-center align-middle">Ações</TableHead>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredCampaigns.map((campaign) => (
              <TableRow key={campaign.id}>
                <TableCell className="text-center align-middle font-medium">
                  {campaign.name}{" "}
                  <span className="text-xs text-muted-foreground tabular-nums">#{campaign.id}</span>
                </TableCell>
                <TableCell className="text-center align-middle">
                  <Badge variant={campaign.paused ? "warning-light" : "success-light"}>
                    {campaign.paused ? "Pausada" : "Ativa"}
                  </Badge>
                </TableCell>
                <TableCell className="text-center align-middle">
                  <Badge
                    variant={campaign.allowsManual ? "info-light" : "outline"}
                    className={campaign.allowsManual ? "text-info" : undefined}
                  >
                    {campaign.allowsManual ? "Liberado" : "Bloqueado"}
                  </Badge>
                </TableCell>
                <TableCell className="text-center align-middle">
                  {campaign.isPredictive ? "Preditiva" : "Manual / Ativa"}
                </TableCell>
                <TableCell className="text-center align-middle tabular-nums text-muted-foreground">
                  {campaign.acwTimeout !== null ? `${campaign.acwTimeout}s` : "—"}
                </TableCell>
                {canManageCampaigns ? (
                  <TableCell className="text-center align-middle">
                    <div className="inline-flex items-center justify-center gap-2">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-9"
                            aria-label={campaign.paused ? "Ativar campanha" : "Pausar campanha"}
                            disabled={isMutating}
                            onClick={() =>
                              void onUpdateCampaign(campaign.id, { paused: !campaign.paused })
                            }
                          >
                            {campaign.paused ? (
                              <Play className="size-4" />
                            ) : (
                              <Pause className="size-4" />
                            )}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {campaign.paused ? "Ativar campanha" : "Pausar campanha"}
                        </TooltipContent>
                      </Tooltip>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-10 gap-1.5"
                        disabled={isMutating}
                        onClick={() => openEdit(campaign)}
                      >
                        <Pencil className="size-3.5" />
                        Editar
                      </Button>
                    </div>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {canManageCampaigns ? (
        <DialerCampaignDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          editingCampaign={editingCampaign}
          isSubmitting={isMutating}
          onCreate={onCreateCampaign}
          onUpdate={onUpdateCampaign}
        />
      ) : null}
    </div>
    </TooltipProvider>
  )
}
