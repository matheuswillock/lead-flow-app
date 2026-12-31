"use client"

import { useMemo, useState } from "react"
import { ArrowDown, ArrowUp, ListPlus, Pencil, Plus, Trash2 } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"
import { LEAD_CUSTOM_FIELD_TYPE_LABELS, type LeadCustomFieldDefinitionDTO } from "@/lib/leadCustomFields/types"
import { useTeamActions, useTeamResource } from "../../context/useTeamSettings"
import type { DirectorySession } from "../../services/ITeamDirectoryService"
import type { ITeamSettingsService } from "../../services/ITeamSettingsService"
import { nextFieldPosition, planFieldMove } from "../../utils/customFieldOrder"
import { ConfirmDialog } from "../DirectoryDialog"
import { CustomFieldDialog } from "./CustomFieldDialog"
import { ResourceState, SettingsSection } from "./SettingsSection"

type Definition = LeadCustomFieldDefinitionDTO
type OpenDialog = { kind: "form"; field?: Definition } | { kind: "remove"; field: Definition }

const loadFields = (service: ITeamSettingsService, session: DirectorySession) => service.getCustomFields(session)

export function CustomFieldsSection({ teamId }: { teamId: string }) {
  const resource = useTeamResource(teamId, loadFields)
  const { isBusy, run } = useTeamActions(teamId)
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const fields = useMemo(
    () => [...(resource.data ?? [])].sort((left, right) => left.displayOrder - right.displayOrder),
    [resource.data]
  )
  if (!resource.data) return <ResourceState resource={resource} label="Carregando campos personalizados" />

  const move = async (from: number, to: number) => {
    for (const { id, displayOrder } of planFieldMove(fields, from, to)) {
      const response = await run((service, session) => service.updateCustomField(session, id, { displayOrder }))
      if (!response) return
      if (!response.ok) break
    }
    await resource.reload()
  }
  const remove = async (field: Definition) => {
    const response = await run((service, session) => service.removeCustomField(session, field.id), "Campo removido.")
    if (!response?.ok) return
    setDialog(null)
    await resource.reload()
  }

  return (
    <>
      <SettingsSection
        title="Campos personalizados"
        description="Aparecem no formulário de leads só deste time. Os campos públicos também aparecem no formulário de captação."
        action={
          fields.length > 0 && (
            <Button type="button" variant="outline" onClick={() => setDialog({ kind: "form" })}>
              <Plus data-icon="inline-start" />
              Novo campo
            </Button>
          )
        }
      >
        {fields.length > 0 ? (
          <ul className="divide-y border-t">
            {fields.map((field, index) => (
              <FieldRow
                key={field.id}
                field={field}
                isFirst={index === 0}
                isLast={index === fields.length - 1}
                isBusy={isBusy}
                onMove={(step) => void move(index, index + step)}
                onEdit={() => setDialog({ kind: "form", field })}
                onRemove={() => setDialog({ kind: "remove", field })}
              />
            ))}
          </ul>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ListPlus />
              </EmptyMedia>
              <EmptyTitle>Nenhum campo personalizado</EmptyTitle>
              <EmptyDescription>Crie campos para guardar informações que só este time usa.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button type="button" onClick={() => setDialog({ kind: "form" })}>
                <Plus data-icon="inline-start" />
                Criar campo
              </Button>
            </EmptyContent>
          </Empty>
        )}
      </SettingsSection>
      {dialog?.kind === "form" && (
        <CustomFieldDialog
          teamId={teamId}
          field={dialog.field}
          newFieldPosition={nextFieldPosition(fields)}
          onClose={() => setDialog(null)}
          onSaved={resource.reload}
        />
      )}
      {dialog?.kind === "remove" && (
        <ConfirmDialog
          title={`Remover o campo ${dialog.field.label}?`}
          confirmLabel="Remover campo"
          isBusy={isBusy}
          onCancel={() => setDialog(null)}
          onConfirm={() => void remove(dialog.field)}
        >
          Se algum lead já tiver esse campo preenchido, ele fica inativo em vez de ser excluído, e os dados são mantidos.
        </ConfirmDialog>
      )}
    </>
  )
}

type FieldRowProps = {
  field: Definition
  isFirst: boolean
  isLast: boolean
  isBusy: boolean
  onMove: (step: -1 | 1) => void
  onEdit: () => void
  onRemove: () => void
}

function FieldRow({ field, isFirst, isLast, isBusy, onMove, onEdit, onRemove }: FieldRowProps) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
      <div className="flex min-w-0 flex-1 basis-52 flex-col gap-1.5 text-sm">
        <span className="font-medium break-words">{field.label}</span>
        <span className="flex flex-wrap gap-1.5">
          <Badge variant="secondary" radius="full">
            {LEAD_CUSTOM_FIELD_TYPE_LABELS[field.type]}
          </Badge>
          {field.isRequired && (
            <Badge variant="outline" radius="full">
              Obrigatório
            </Badge>
          )}
          <Badge variant="outline" radius="full">
            {field.showOnPublicForm ? "Público" : "Interno"}
          </Badge>
          {!field.isActive && (
            <Badge variant="outline" radius="full">
              Inativo
            </Badge>
          )}
        </span>
      </div>
      <div className="flex">
        <RowAction label={`Subir ${field.label}`} disabled={isFirst || isBusy} onClick={() => onMove(-1)}>
          <ArrowUp />
        </RowAction>
        <RowAction label={`Descer ${field.label}`} disabled={isLast || isBusy} onClick={() => onMove(1)}>
          <ArrowDown />
        </RowAction>
        <RowAction label={`Editar ${field.label}`} disabled={isBusy} onClick={onEdit}>
          <Pencil />
        </RowAction>
        <RowAction label={`Remover ${field.label}`} disabled={isBusy} onClick={onRemove}>
          <Trash2 />
        </RowAction>
      </div>
    </li>
  )
}

type RowActionProps = { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }

function RowAction({ label, ...props }: RowActionProps) {
  return <Button type="button" variant="ghost" size="icon" aria-label={label} title={label} {...props} />
}
