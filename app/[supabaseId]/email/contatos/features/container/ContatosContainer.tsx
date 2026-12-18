"use client"

import { BookUser } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Separator } from "@/components/reui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import { useContactsContext } from "../context/ContactsContext"
import { ContactListPanel } from "../components/ContactListPanel"
import { ContactListCreateModal } from "../components/ContactListCreateModal"
import { ContactAddModal } from "../components/ContactAddModal"
import { ContactsTable } from "../components/ContactsTable"
import { ContactImportButton } from "../components/ContactImportButton"
import { ContactListQuarantineBanner } from "../components/ContactListQuarantineBanner"
import { ContatosSelectedListHeader } from "../components/ContatosSelectedListHeader"
import { ContactListSegmentPicker } from "../components/contact-import/ContactListSegmentPicker"
import { useOptionalFeatureAccess } from "@/app/context/FeatureAccessContext"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { useStudioEmailRuntime } from "@/lib/email/use-studio-email-runtime"
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard"
import { useIsReadOnlyAccess } from "@/app/[supabaseId]/components/useIsReadOnlyAccess"

export function ContatosContainer() {
  const { readOnly, hideRadarSegments } = useStudioEmailRuntime()
  const isAccountReadOnly = useIsReadOnlyAccess()
  const {
    selectedListId,
    lists,
    supabaseId,
    handleSelectList,
    handleSetListSegment,
    handleReleaseQuarantine,
  } = useContactsContext()
  const featureAccess = useOptionalFeatureAccess()
  const hasRadar = hideRadarSegments
    ? false
    : Boolean(featureAccess?.hasAccess(FEATURE_SLUGS.RADAR))

  const selectedList = lists.find((l) => l.id === selectedListId) ?? null

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BookUser className="size-6" />
          <h1 className="text-2xl font-semibold">Contatos</h1>
        </div>
        <ContactListCreateModal
          trigger={
            <ReadOnlyActionGuard isReadOnly={readOnly || isAccountReadOnly}>
              <Button size="sm" className="min-h-11" disabled={readOnly}>+ Nova Lista</Button>
            </ReadOnlyActionGuard>
          }
        />
      </div>

      {/* Mobile — list picker replaces the fixed sidebar below lg */}
      <div className="flex flex-col gap-2 lg:hidden">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Listas
        </p>
        <Select
          value={selectedListId ?? ""}
          onValueChange={(value) => handleSelectList(value)}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Selecione uma lista" />
          </SelectTrigger>
          <SelectContent>
            {lists.map((list) => (
              <SelectItem key={list.id} value={list.id}>
                {list.name} ({list.totalContacts.toLocaleString("pt-BR")})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Left panel — list of contact lists (desktop only) */}
        <div className="hidden w-64 shrink-0 flex-col gap-2 lg:flex">
          <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Listas
          </p>
          <ContactListPanel />
        </div>

        <Separator orientation="vertical" className="hidden h-auto lg:block" />

        {/* Right panel — contacts */}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {!selectedListId ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-24 text-center">
              <BookUser className="mb-3 size-10 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                Selecione uma lista para visualizar os contatos
              </p>
            </div>
          ) : (
            <>
              {selectedList?.isQuarantined ? (
                <ContactListQuarantineBanner
                  list={selectedList}
                  readOnly={readOnly}
                  onRelease={() => handleReleaseQuarantine(selectedList.id)}
                />
              ) : null}
              <div className="flex flex-col gap-2">
                <ContatosSelectedListHeader
                  listName={selectedList?.name ?? ""}
                  activeImport={selectedList?.activeImport}
                  actions={
                    !selectedList?.isBlocklist && (!readOnly || isAccountReadOnly) ? (
                      <div className="flex items-center gap-2">
                        <ContactAddModal
                          trigger={
                            <ReadOnlyActionGuard isReadOnly={isAccountReadOnly}>
                              <Button size="sm" variant="outline">+ Adicionar contato</Button>
                            </ReadOnlyActionGuard>
                          }
                        />
                        {isAccountReadOnly ? (
                          <ReadOnlyActionGuard isReadOnly>
                            <Button size="sm" variant="outline">Importar contatos</Button>
                          </ReadOnlyActionGuard>
                        ) : (
                          <ContactImportButton />
                        )}
                      </div>
                    ) : selectedList?.isBlocklist ? (
                      <p className="text-sm text-muted-foreground">
                        Lista somente leitura — contatos entram via descadastro.
                      </p>
                    ) : null
                  }
                />
                {hasRadar && !selectedList?.isBlocklist && selectedListId && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Segmento do Radar:</span>
                    <ContactListSegmentPicker
                      listId={selectedListId}
                      supabaseId={supabaseId}
                      selectedSegmentId={selectedList?.radarSegmentId ?? null}
                      selectedSegmentName={selectedList?.radarSegment?.name ?? null}
                      onSelect={(id, _name) => void handleSetListSegment(selectedListId, id)}
                      onClear={() => void handleSetListSegment(selectedListId, null)}
                      disabled={readOnly}
                    />
                  </div>
                )}
              </div>
              <ContactsTable />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
