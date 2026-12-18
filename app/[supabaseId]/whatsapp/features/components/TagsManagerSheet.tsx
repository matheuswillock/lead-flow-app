"use client"

import * as React from "react"
import { Check, Pencil, Trash2 } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/reui/alert-dialog"
import { Button } from "@/components/reui/button"
import { Input } from "@/components/reui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/reui/sheet"
import { cn } from "@/lib/utils"
import { TAG_COLOR_PALETTE, type LeadTagOption } from "../context/WhatsAppStudioFilterTypes"

interface TagsManagerSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tags: LeadTagOption[]
  onCreateTag: (name: string, color: string) => Promise<unknown>
  onUpdateTag: (tagId: string, name: string, color: string) => Promise<unknown>
  onDeleteTag: (tagId: string) => Promise<unknown>
}

function formatLeadCount(count: number): string {
  return count === 1 ? "1 lead" : `${count} leads`
}

export function TagsManagerSheet({
  open,
  onOpenChange,
  tags,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
}: TagsManagerSheetProps) {
  const [name, setName] = React.useState("")
  const [color, setColor] = React.useState<string>(TAG_COLOR_PALETTE[4])
  const [isCreating, setIsCreating] = React.useState(false)
  const [createError, setCreateError] = React.useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = React.useState<LeadTagOption | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)
  const [deleteError, setDeleteError] = React.useState<string | null>(null)
  const [editingTag, setEditingTag] = React.useState<LeadTagOption | null>(null)
  const [editName, setEditName] = React.useState("")
  const [editColor, setEditColor] = React.useState<string>(TAG_COLOR_PALETTE[4])
  const [isUpdating, setIsUpdating] = React.useState(false)
  const [updateError, setUpdateError] = React.useState<string | null>(null)

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || isCreating) return
    setIsCreating(true)
    setCreateError(null)
    try {
      await onCreateTag(trimmed, color)
      setName("")
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "Erro ao criar etiqueta")
    } finally {
      setIsCreating(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await onDeleteTag(pendingDelete.id)
      setPendingDelete(null)
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Erro ao apagar etiqueta")
    } finally {
      setIsDeleting(false)
    }
  }

  const handleUpdate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingTag || !editName.trim() || isUpdating) return
    setIsUpdating(true)
    setUpdateError(null)
    try {
      await onUpdateTag(editingTag.id, editName.trim(), editColor)
      setEditingTag(null)
    } catch (error) {
      setUpdateError(error instanceof Error ? error.message : "Erro ao atualizar etiqueta")
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="left" className="w-full gap-0 p-0 sm:max-w-sm">
          <SheetHeader className="border-b p-4">
            <SheetTitle>Etiquetas do time</SheetTitle>
            <SheetDescription>
              Etiquetas ficam presas ao lead e servem de filtro na lista de conversas.
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleCreate} className="flex flex-col gap-3 border-b p-4">
            <label htmlFor="tag-name-input" className="text-sm font-medium">
              Nova etiqueta
            </label>
            <div className="flex gap-2">
              <Input
                id="tag-name-input"
                value={name}
                maxLength={40}
                placeholder="Ex.: Cliente VIP"
                onChange={(event) => setName(event.target.value)}
                className="min-h-11"
              />
              <Button
                type="submit"
                disabled={!name.trim() || isCreating}
                className="min-h-11 shrink-0"
              >
                {isCreating ? "Criando..." : "Criar"}
              </Button>
            </div>
            <fieldset className="flex flex-wrap gap-1">
              <legend className="sr-only">Cor da etiqueta</legend>
              {TAG_COLOR_PALETTE.map((hex, index) => {
                const selected = hex === color
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Cor ${index + 1} de ${TAG_COLOR_PALETTE.length}`}
                    aria-pressed={selected}
                    onClick={() => setColor(hex)}
                    className={cn(
                      "flex size-11 items-center justify-center rounded-md transition-colors hover:bg-muted/50",
                      selected && "bg-muted",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn("size-5 rounded-full", selected && "ring-2 ring-ring ring-offset-2 ring-offset-background")}
                      style={{ backgroundColor: hex }}
                    />
                  </button>
                )
              })}
            </fieldset>
            {createError ? (
              <p role="alert" className="text-xs text-destructive">
                {createError}
              </p>
            ) : null}
          </form>

          <div className="flex-1 overflow-y-auto p-2">
            {tags.length === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                Nenhuma etiqueta ainda. Crie a primeira acima.
              </p>
            ) : (
              <ul className="divide-y">
                {tags.map((tag) => (
                  <li key={tag.id} className="flex min-h-11 items-start gap-2 px-2 py-2">
                    {editingTag?.id === tag.id ? (
                      <form onSubmit={handleUpdate} className="flex min-w-0 flex-1 flex-col gap-2">
                        <Input
                          aria-label="Nome da etiqueta"
                          value={editName}
                          maxLength={40}
                          onChange={(event) => setEditName(event.target.value)}
                          className="min-h-11"
                        />
                        <fieldset className="flex flex-wrap gap-1">
                          <legend className="sr-only">Cor da etiqueta</legend>
                          {TAG_COLOR_PALETTE.map((hex, index) => (
                            <button
                              key={hex}
                              type="button"
                              aria-label={`Cor ${index + 1} de ${TAG_COLOR_PALETTE.length}`}
                              aria-pressed={hex === editColor}
                              onClick={() => setEditColor(hex)}
                              className={cn(
                                "flex size-11 items-center justify-center rounded-md",
                                hex === editColor && "bg-muted",
                              )}
                            >
                              <span
                                aria-hidden
                                className={cn(
                                  "size-5 rounded-full",
                                  hex === editColor && "ring-2 ring-ring ring-offset-2 ring-offset-background",
                                )}
                                style={{ backgroundColor: hex }}
                              />
                            </button>
                          ))}
                        </fieldset>
                        {updateError ? <p role="alert" className="text-xs text-destructive">{updateError}</p> : null}
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            className="min-h-11"
                            disabled={isUpdating}
                            onClick={() => setEditingTag(null)}
                          >
                            Cancelar
                          </Button>
                          <Button type="submit" className="min-h-11" disabled={!editName.trim() || isUpdating}>
                            <Check aria-hidden="true" />
                            Salvar
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <span
                          aria-hidden
                          className="mt-1 size-3 shrink-0 rounded-full"
                          style={{ backgroundColor: tag.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{tag.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatLeadCount(tag.assignmentCount)}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar etiqueta ${tag.name}`}
                          onClick={() => {
                            setEditingTag(tag)
                            setEditName(tag.name)
                            setEditColor(tag.color)
                            setUpdateError(null)
                          }}
                          className="size-11 text-muted-foreground"
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Apagar etiqueta ${tag.name}`}
                          onClick={() => {
                            setDeleteError(null)
                            setPendingDelete(tag)
                          }}
                          className="size-11 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next && !isDeleting) setPendingDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar etiqueta?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete
                ? `"${pendingDelete.name}" será removida de todos os leads que a usam. ${formatLeadCount(pendingDelete.assignmentCount)} usam essa etiqueta. Não dá para desfazer.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError ? (
            <p role="alert" className="text-xs text-destructive">
              {deleteError}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault()
                void handleConfirmDelete()
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {isDeleting ? "Apagando..." : "Apagar etiqueta"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
