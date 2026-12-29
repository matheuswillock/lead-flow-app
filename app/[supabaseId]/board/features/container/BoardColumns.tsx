import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import { FilePen, Mail, Phone } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanOverlay,
  type KanbanCommitMeta,
} from "@/components/reui/kanban";
import { getLeadStatusStageColor } from "@/lib/lead-status";
import { COLUMNS, formatDate } from "../context/BoardContext";
import useBoardContext from "../context/BoardHook";
import { useTimezone } from "@/app/context/TimezoneContext";
import { DraftLeadIndicator } from "@/app/[supabaseId]/components/DraftLeadIndicator";
import { useIsReadOnlyAccess } from "@/app/[supabaseId]/components/useIsReadOnlyAccess";
import { NoLeadsEmpty } from "@/app/[supabaseId]/components/NoLeadsEmpty";
import { LeadsLoader } from "./LeadsLoader";
import { LeadsError } from "./LeadsError";
import { LeadCard } from "./LeadCard";
import { ColumnKey, Lead } from "../context/BoardTypes";

interface BoardColumnsProps {
    onFinalizeContract: (lead: Lead) => void;
    onScheduleMeeting: (lead: Lead) => void;
    onNoShow: (lead: Lead) => void;
    onResendScheduleInvite: (lead: Lead) => void;
    onConfirmMeetingPresence: (lead: Lead) => void;
    confirmingPresenceLeadId: string | null;
}

export default function BoardColumns({
    onFinalizeContract,
    onScheduleMeeting,
    onNoShow,
    onResendScheduleInvite,
    onConfirmMeetingPresence,
    confirmingPresenceLeadId,
}: BoardColumnsProps) {
    const {
        data,
        draftLeads,
        openNewLeadDialog,
        filtered,
        filteredDraftLeads,
        onlyDraft,
        isLoading,
        errors,
        handleCardClick,
        moveLeadToColumn,
    } = useBoardContext();
    const { tz } = useTimezone();
    const isReadOnlyAccess = useIsReadOnlyAccess();

    const [previewColumns, setPreviewColumns] = useState<Record<string, Lead[]> | null>(null);
    const isDraggingRef = useRef(false);

    const columnsMap = useMemo(() => {
        const map: Record<string, Lead[]> = {};
        for (const { key } of COLUMNS) {
            map[key] = filtered[key] ?? [];
        }
        return map;
    }, [filtered]);

    const activeColumns = previewColumns ?? columnsMap;

    const leadById = useMemo(() => {
        const map = new Map<string, Lead>();
        for (const items of Object.values(activeColumns)) {
            for (const item of items) {
                map.set(item.id, item);
            }
        }
        return map;
    }, [activeColumns]);

    const handleCardOpen = useCallback(
        (lead: Lead) => {
            if (isDraggingRef.current) return;
            handleCardClick(lead);
        },
        [handleCardClick],
    );

    const handleDragStart = useCallback(() => {
        isDraggingRef.current = true;
    }, []);

    const handleDragCancel = useCallback(() => {
        setPreviewColumns(null);
        window.setTimeout(() => {
            isDraggingRef.current = false;
        }, 0);
    }, []);

    const handleValueCommit = useCallback(
        (_nextValue: Record<string, Lead[]>, meta: KanbanCommitMeta<Lead>) => {
            window.setTimeout(() => {
                isDraggingRef.current = false;
            }, 0);

            if (
                meta.kind !== "item" ||
                meta.activeContainer === meta.overContainer
            ) {
                setPreviewColumns(null);
                return;
            }

            const leadId = String(meta.event.active.id);
            const fromColumn = meta.activeContainer as ColumnKey;
            const toColumn = meta.overContainer as ColumnKey;

            void moveLeadToColumn(leadId, fromColumn, toColumn).finally(() => {
                setPreviewColumns(null);
            });
        },
        [moveLeadToColumn],
    );

    if (isLoading) {
        return <LeadsLoader />;
    }

    if (errors.api) {
        return <LeadsError error={errors.api} />;
    }

    const teamHasNoLeads =
        draftLeads.length === 0 && Object.values(data).every((column) => column.length === 0);
    if (teamHasNoLeads) {
        return <NoLeadsEmpty onNewLead={openNewLeadDialog} />;
    }

    if (onlyDraft) {
        return (
            <div className="flex min-h-0 flex-1 flex-col gap-4">
                <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
                    <FilePen className="size-4 shrink-0 text-foreground" />
                    <span>
                        Exibindo rascunhos ({filteredDraftLeads.length}). Clique em um card para completar os dados e enviá-lo para o funil.
                    </span>
                </div>

                {filteredDraftLeads.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed bg-card p-10 text-center">
                        <FilePen className="size-8 text-muted-foreground" />
                        <p className="text-base font-medium text-foreground">
                            Nenhum rascunho encontrado
                        </p>
                        <p className="max-w-md text-sm text-muted-foreground">
                            Salve um novo lead como rascunho para retomá-lo aqui antes de enviá-lo ao funil.
                        </p>
                    </div>
                ) : (
                    <div className="kanban-scrollbar grid min-h-0 flex-1 auto-rows-max grid-cols-1 gap-3 overflow-y-auto pb-2 pr-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {filteredDraftLeads.map((lead) => (
                            <button
                                key={lead.id}
                                type="button"
                                onClick={() => handleCardClick(lead)}
                                className="flex flex-col gap-2.5 rounded-xl border border-dashed border-border bg-card p-4 text-left shadow-sm transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-foreground">
                                            {lead.name}
                                        </p>
                                        {lead.leadCode ? (
                                            <p className="text-xs text-muted-foreground">
                                                ID: {lead.leadCode}
                                            </p>
                                        ) : null}
                                    </div>
                                    <DraftLeadIndicator />
                                </div>

                                <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                                    {lead.phone ? (
                                        <span className="flex items-center gap-1.5 truncate">
                                            <Phone className="size-3.5 shrink-0" />
                                            {lead.phone}
                                        </span>
                                    ) : null}
                                    {lead.email ? (
                                        <span className="flex items-center gap-1.5 truncate">
                                            <Mail className="size-3.5 shrink-0" />
                                            {lead.email}
                                        </span>
                                    ) : null}
                                    {!lead.phone && !lead.email ? (
                                        <span>Contato ainda não preenchido</span>
                                    ) : null}
                                </div>

                                <p className="text-[11px] text-muted-foreground">
                                    Atualizado em {formatDate(lead.updatedAt || lead.createdAt, tz)}
                                </p>
                            </button>
                        ))}
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="relative flex min-h-0 flex-1 flex-col">
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-background to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-background to-transparent" />

            <Kanban
                value={activeColumns}
                onValueChange={setPreviewColumns}
                onValueCommit={handleValueCommit}
                onDragStart={handleDragStart}
                onDragCancel={handleDragCancel}
                getItemValue={(lead) => lead.id}
                restoreOnCancel
                className="flex min-h-0 flex-1 flex-col"
            >
                <KanbanBoard className="kanban-scrollbar flex min-h-0 flex-1 items-stretch gap-4 overflow-x-auto pb-2 pr-2">
                    {COLUMNS.map(({ key, title }) => {
                        const items = activeColumns[key] ?? [];
                        return (
                            <KanbanColumn
                                key={key}
                                value={key}
                                disabled
                                className="flex h-full min-h-0 w-[19rem] shrink-0 flex-col rounded-2xl border bg-card p-3 opacity-100 shadow-sm"
                            >
                                <div
                                    className="board-column-head mb-2.5 flex h-11 shrink-0 items-center justify-between rounded-lg px-3 py-1.5"
                                    style={{ "--stage-color": getLeadStatusStageColor(key) } as CSSProperties}
                                >
                                    <h2 className="truncate text-sm font-semibold">{title}</h2>
                                    <Badge variant="secondary" className="rounded-full tabular-nums">
                                        {items.length}
                                    </Badge>
                                </div>

                                <KanbanColumnContent
                                    value={key}
                                    className="kanban-scrollbar flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-0.5 pr-1.5"
                                >
                                    {items.length === 0 ? (
                                        <div className="flex min-h-24 flex-1 items-center justify-center rounded-xl border border-dashed border-border/70 text-sm text-muted-foreground">
                                            {isReadOnlyAccess ? "Nenhum lead" : "Solte aqui"}
                                        </div>
                                    ) : (
                                        items.map((lead) => (
                                            <LeadCard
                                                key={lead.id}
                                                lead={lead}
                                                columnKey={key}
                                                handleCardClick={handleCardOpen}
                                                onFinalizeContract={onFinalizeContract}
                                                onScheduleMeeting={onScheduleMeeting}
                                                onNoShow={onNoShow}
                                                onResendScheduleInvite={onResendScheduleInvite}
                                                onConfirmMeetingPresence={onConfirmMeetingPresence}
                                                isConfirmingMeetingPresence={confirmingPresenceLeadId === lead.id}
                                                attachmentCount={lead.attachmentCount || 0}
                                            />
                                        ))
                                    )}
                                </KanbanColumnContent>
                            </KanbanColumn>
                        );
                    })}
                </KanbanBoard>

                <KanbanOverlay>
                    {({ value }) => {
                        const draggedLead = leadById.get(String(value));
                        if (!draggedLead) {
                            return (
                                <div className="h-24 w-[18rem] rounded-xl border-2 border-dashed border-primary/50 bg-card/85 shadow-lg" />
                            );
                        }
                        return (
                            <div className="w-[18rem] rotate-1 opacity-95 shadow-xl">
                                <LeadCard
                                    lead={draggedLead}
                                    columnKey={(draggedLead.status as ColumnKey) ?? "new_opportunity"}
                                    handleCardClick={() => undefined}
                                    isOverlay
                                    attachmentCount={draggedLead.attachmentCount || 0}
                                />
                            </div>
                        );
                    }}
                </KanbanOverlay>
            </Kanban>
        </div>
    );
}
