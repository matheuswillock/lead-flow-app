import { useEffect, useRef, type CSSProperties } from "react";
import { FilePen, Mail, Phone } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { getLeadStatusStageColor } from "@/lib/lead-status";
import { div as MotionDiv } from "framer-motion/client";
import { COLUMNS, formatDate } from "../context/BoardContext";
import useBoardContext from "../context/BoardHook";
import { useTimezone } from "@/app/context/TimezoneContext";
import { DraftLeadIndicator } from "@/app/[supabaseId]/components/DraftLeadIndicator";
import { useIsReadOnlyAccess } from "@/app/[supabaseId]/components/useIsReadOnlyAccess";
import { NoLeadsEmpty } from "@/app/[supabaseId]/components/NoLeadsEmpty";
import { LeadsLoader } from "./LeadsLoader";
import { LeadsError } from "./LeadsError";
import { LeadCard } from "./LeadCard";
import { Lead } from "../context/BoardTypes";

const EDGE_AUTOSCROLL_THRESHOLD_PX = 96;
const EDGE_AUTOSCROLL_MAX_SPEED_PX = 24;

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
        handleCardMouseDown,
        handleCardDragStart,
        handleCardClick,
        onDrop,
        onDragOver
    } = useBoardContext();
    const { tz } = useTimezone();
    const isReadOnlyAccess = useIsReadOnlyAccess();

    const scrollContainerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const container = scrollContainerRef.current;
        if (!container) return;

        let rafId: number | null = null;
        let speed = 0;

        const step = () => {
            if (speed === 0) {
                rafId = null;
                return;
            }
            container.scrollLeft += speed;
            rafId = requestAnimationFrame(step);
        };

        const ensureLoop = () => {
            if (rafId === null) {
                rafId = requestAnimationFrame(step);
            }
        };

        const stopLoop = () => {
            if (rafId !== null) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
            speed = 0;
        };

        const handleDragOver = (event: DragEvent) => {
            const rect = container.getBoundingClientRect();
            const distanceFromLeft = event.clientX - rect.left;
            const distanceFromRight = rect.right - event.clientX;

            if (distanceFromLeft < EDGE_AUTOSCROLL_THRESHOLD_PX) {
                const ratio = Math.max(0, 1 - distanceFromLeft / EDGE_AUTOSCROLL_THRESHOLD_PX);
                speed = -Math.ceil(ratio * EDGE_AUTOSCROLL_MAX_SPEED_PX);
                ensureLoop();
            } else if (distanceFromRight < EDGE_AUTOSCROLL_THRESHOLD_PX) {
                const ratio = Math.max(0, 1 - distanceFromRight / EDGE_AUTOSCROLL_THRESHOLD_PX);
                speed = Math.ceil(ratio * EDGE_AUTOSCROLL_MAX_SPEED_PX);
                ensureLoop();
            } else {
                stopLoop();
            }
        };

        const handleDragLeave = (event: DragEvent) => {
            const nextTarget = event.relatedTarget as Node | null;
            if (!nextTarget || !container.contains(nextTarget)) {
                stopLoop();
            }
        };

        container.addEventListener("dragover", handleDragOver);
        container.addEventListener("dragleave", handleDragLeave);
        container.addEventListener("drop", stopLoop);
        window.addEventListener("dragend", stopLoop);

        return () => {
            stopLoop();
            container.removeEventListener("dragover", handleDragOver);
            container.removeEventListener("dragleave", handleDragLeave);
            container.removeEventListener("drop", stopLoop);
            window.removeEventListener("dragend", stopLoop);
        };
    }, []);

    if (isLoading) {
        return (
            <LeadsLoader />
        );
    }

    if (errors.api) {
        return (
            <LeadsError error={errors.api} />
        );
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
            <div className="absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-background to-transparent pointer-events-none" />
            <div className="absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background to-transparent pointer-events-none" />

            <div
                ref={scrollContainerRef}
                className="kanban-scrollbar grid auto-cols-[minmax(18rem,20rem)] grid-flow-col gap-4 overflow-x-auto pb-2 pr-2 flex-1 min-h-0 h-full items-stretch"
            >
                {COLUMNS.map(({ key, title }) => {
                    const items = filtered[key] || [];
                    return (
                        <MotionDiv
                            key={key}
                            className="group col-span-1 flex h-full min-h-0 flex-col rounded-2xl border bg-card p-3 shadow-sm"
                            drag={false}
                            onDrop={(e) => onDrop(e, key)}
                            onDragOver={onDragOver}
                        >
                            {/* Column Header */}
                            <div
                                className="board-column-head mb-2 flex h-12 items-center justify-between rounded-md px-2 py-1"
                                style={{ "--stage-color": getLeadStatusStageColor(key) } as CSSProperties}
                            >
                                <h2 className="text-base font-semibold">{title}</h2>
                                <Badge variant="secondary" className="rounded-full">
                                    {items.length}
                                </Badge>
                            </div>

                            {/* Cards Zone */}
                            <div className="kanban-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pr-3">
                                {items.length === 0 && (
                                    <div className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-dashed text-sm text-muted-foreground">
                                        {isReadOnlyAccess ? "Nenhum lead" : "Solte aqui"}
                                    </div>
                                )}

                                {items.map((lead) => (
                                    <LeadCard
                                        key={lead.id}
                                        lead={lead}
                                        columnKey={key}
                                        handleCardMouseDown={handleCardMouseDown}
                                        handleCardDragStart={handleCardDragStart}
                                        handleCardClick={handleCardClick}
                                        onFinalizeContract={onFinalizeContract}
                                        onScheduleMeeting={onScheduleMeeting}
                                        onNoShow={onNoShow}
                                        onResendScheduleInvite={onResendScheduleInvite}
                                        onConfirmMeetingPresence={onConfirmMeetingPresence}
                                        isConfirmingMeetingPresence={confirmingPresenceLeadId === lead.id}
                                        attachmentCount={lead.attachmentCount || 0}
                                    />
                                ))}
                            </div>
                        </MotionDiv>
                    );
                })}
            </div>
      </div>
    );
}
