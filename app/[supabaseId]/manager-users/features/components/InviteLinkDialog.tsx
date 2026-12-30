"use client"

import { useId, useState } from "react"
import { Copy, ExternalLink, Link2, MessageCircle } from "lucide-react"
import { toast } from "@/components/smoothui/toast"
import { Button } from "@/components/reui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/reui/field"
import { Input } from "@/components/reui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import type { DirectoryLink, DirectoryTeam } from "@/lib/teams/team-directory"
import { useTeamDirectory } from "../context/TeamDirectoryContext"
import { formatExpiration, plural } from "../utils/directoryFormat"
import { ConfirmDialog, DirectoryDialog } from "./DirectoryDialog"
import { DirectoryNote } from "./DirectoryNote"

function linkUrl(link: DirectoryLink): string {
  return `${window.location.origin}${link.path}`
}

async function copyLink(link: DirectoryLink): Promise<void> {
  try {
    await navigator.clipboard.writeText(linkUrl(link))
    toast.success("Link copiado.")
  } catch {
    toast.error("Não foi possível copiar. Selecione o link e copie manualmente.")
  }
}

/** Sem número: o WhatsApp abre para a pessoa escolher o contato ou o grupo da equipe. */
function whatsAppUrl(link: DirectoryLink): string {
  const message = `Olá! Preencha seu cadastro para acessar o sistema da nossa equipe: ${linkUrl(link)}`
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}

function CreatedLink({ link, teamName }: { link: DirectoryLink; teamName: string }) {
  const id = useId()
  return (
    <Field className="gap-2">
      <FieldLabel htmlFor={id}>Link do time {teamName}</FieldLabel>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input id={id} readOnly value={linkUrl(link)} className="sm:flex-1" onFocus={(event) => event.target.select()} />
        <Button type="button" onClick={() => copyLink(link)}>
          <Copy data-icon="inline-start" />
          Copiar
        </Button>
      </div>
      <FieldDescription>Vence em 7 dias. O mesmo link serve para a equipe toda.</FieldDescription>
      <div className="flex flex-wrap gap-2 pt-2">
        <Button asChild variant="outline">
          <a href={whatsAppUrl(link)} target="_blank" rel="noopener noreferrer">
            <MessageCircle data-icon="inline-start" />
            Enviar pelo WhatsApp
          </a>
        </Button>
        <Button asChild variant="ghost">
          <a href={link.path} target="_blank" rel="noopener noreferrer">
            <ExternalLink data-icon="inline-start" />
            Ver como o funcionário vê
          </a>
        </Button>
      </div>
    </Field>
  )
}

type InviteLinkDialogProps = { links: DirectoryLink[]; teams: DirectoryTeam[]; onClose: () => void }

export function InviteLinkDialog({ links, teams, onClose }: InviteLinkDialogProps) {
  const { cancelLink, createLink, isSaving } = useTeamDirectory()
  const teamFieldId = useId()
  const [teamId, setTeamId] = useState(teams[0]?.id ?? "")
  const [created, setCreated] = useState<DirectoryLink | null>(null)
  const [canceling, setCanceling] = useState<DirectoryLink | null>(null)
  const teamName = (id: string) => teams.find((team) => team.id === id)?.name ?? "time"
  const otherLinks = links.filter((link) => link.id !== created?.id)

  if (canceling) {
    return (
      <ConfirmDialog
        title="Cancelar este link?"
        confirmLabel="Cancelar link"
        isBusy={isSaving}
        onCancel={() => setCanceling(null)}
        onConfirm={async () => {
          if (await cancelLink(canceling.id)) setCanceling(null)
        }}
      >
        Quem abrir o link do time {teamName(canceling.teamId)} não consegue mais se cadastrar. Os cadastros já recebidos
        continuam em Pendências.
      </ConfirmDialog>
    )
  }
  return (
    <DirectoryDialog
      title="Enviar link de cadastro"
      description="Cada pessoa preenche nome, telefone e e-mail. Você só aprova."
      onClose={onClose}
      isBusy={isSaving}
    >
      {created ? (
        <CreatedLink link={created} teamName={teamName(created.teamId)} />
      ) : (
        <Field className="gap-2">
          <FieldLabel htmlFor={teamFieldId}>Time</FieldLabel>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={teamId} onValueChange={setTeamId}>
              <SelectTrigger id={teamFieldId} className="min-w-0 max-md:text-base sm:flex-1">
                <SelectValue placeholder="Selecione o time" />
              </SelectTrigger>
              <SelectContent>
                {teams.map((team) => (
                  <SelectItem key={team.id} value={team.id} className="max-lg:min-h-11">
                    {team.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="lg"
              disabled={isSaving || !teamId}
              onClick={async () => setCreated(await createLink(teamId))}
            >
              <Link2 data-icon="inline-start" />
              {isSaving ? "Gerando…" : "Gerar link"}
            </Button>
          </div>
          <FieldDescription>Você confirma o time e define o acesso na aprovação.</FieldDescription>
        </Field>
      )}
      {otherLinks.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold">Links ativos</h3>
          <ul className="divide-y">
            {otherLinks.map((link) => (
              <li key={link.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                  <span className="font-medium break-words">{teamName(link.teamId)}</span>
                  <span className="text-muted-foreground">
                    {plural(link.receivedCount, "cadastro recebido", "cadastros recebidos")} ·{" "}
                    {formatExpiration(link.expiresAt, new Date())}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => copyLink(link)}>
                    Copiar
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={isSaving}
                    onClick={() => setCanceling(link)}
                  >
                    Cancelar link
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <DirectoryNote>Preencher o link não libera acesso nem gera cobrança. Isso só acontece quando você aprova.</DirectoryNote>
    </DirectoryDialog>
  )
}
