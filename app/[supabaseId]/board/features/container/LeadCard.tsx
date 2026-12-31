"use client";

import { memo, useState, type MouseEvent, type PointerEvent } from "react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/reui/card";
import { Button } from "@/components/reui/button";
import { KanbanItem, KanbanItemHandle } from "@/components/reui/kanban";
import { formatDate } from "../context/BoardContext";
import { ColumnKey } from "../context/BoardTypes";
import { AvatarFallback, AvatarImage, Avatar } from "@/components/reui/avatar";
import { LeadResponseDTO } from "@/app/api/v1/leads/DTO/leadResponseDTO";
import {
    AlertTriangle,
    BadgeCheck,
    Calendar,
    CalendarClock,
    CheckCircle,
    Clock,
    Loader2,
    Mail,
    PhoneCall,
    Video,
} from "lucide-react";
import { Paperclip } from "@/components/ui/paperclip";
import { Badge } from "@/components/reui/badge";
import ButtonCopy from "@/components/smoothui/button-copy";
import { toast } from "@/components/smoothui/toast";
import useBoardContext from "../context/BoardHook";
import { useIsReadOnlyAccess } from "@/app/[supabaseId]/components/useIsReadOnlyAccess";
import { cn } from "@/lib/utils";
import {
    isMeetingFollowUpOverdue,
    isMeetingOverdue,
    isMeetingPresenceConfirmationDue,
    canConfirmMeetingPresence,
    getMeetingPresenceBadgeClass,
    getMeetingPresenceBadgeLabel,
    getMeetingPresenceAlertLabel,
} from "@/lib/lead-meeting";
import { useTimezone } from "@/app/context/TimezoneContext";
import { formatIntimezone } from "@/lib/dates";
import { getInitials } from "@/lib/initials";
import { useParams, useRouter } from "next/navigation";
import { useTeamContext } from "@/app/context/TeamContext";
import { getLeadMeetingPublicUrl } from "@/app/[supabaseId]/components/lead-meeting-public-url";
import { toastUserError } from "@/lib/ui/to-user-toast-message";
import { useFeatureAccess } from "@/app/context/FeatureAccessContext";
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs";
import { startDialerLeadCall } from "@/app/[supabaseId]/discador/operador/features/services/dialerClickToCallClient";

interface LeadCardProps {
    lead: LeadResponseDTO;
    columnKey: ColumnKey;
    handleCardClick: (lead: LeadResponseDTO) => void;
    onFinalizeContract?: (lead: LeadResponseDTO) => void;
    onScheduleMeeting?: (lead: LeadResponseDTO) => void;
    onNoShow?: (lead: LeadResponseDTO) => void;
    onResendScheduleInvite?: (lead: LeadResponseDTO) => void;
    onConfirmMeetingPresence?: (lead: LeadResponseDTO) => void;
    isConfirmingMeetingPresence?: boolean;
    attachmentCount?: number;
    isOverlay?: boolean;
}

function stopDragPropagation(event: PointerEvent | MouseEvent) {
    event.stopPropagation();
}

function LeadCardComponent({
    lead,
    columnKey,
    handleCardClick,
    onFinalizeContract,
    onScheduleMeeting,
    onNoShow,
    onResendScheduleInvite,
    onConfirmMeetingPresence,
    isConfirmingMeetingPresence = false,
    attachmentCount = 0,
    isOverlay = false,
}: LeadCardProps) {
    const { leadCardDisplay } = useBoardContext();
    const isReadOnlyAccess = useIsReadOnlyAccess();
    const { tz } = useTimezone();
    const params = useParams();
    const router = useRouter();
    const supabaseId = params.supabaseId as string;
    const { activeTeamId } = useTeamContext();
    const { hasAccess } = useFeatureAccess();
    const [isDialingLead, setIsDialingLead] = useState(false);

    const showName = leadCardDisplay.name;
    const showId = leadCardDisplay.id;
    const showEntryDate = leadCardDisplay.entryDate;
    const showMeetingInfo = leadCardDisplay.meetingInfo;
    const showNotes = leadCardDisplay.notes;
    const notesValue = lead.notes?.trim() || "";
    const showNotesSection = showNotes && notesValue.length > 0;
    const hasHeaderInfo = showName || showId || showEntryDate;

    const canWrite = !isReadOnlyAccess;
    const canFinalizeContract =
        canWrite &&
        (columnKey === "invoicePayment" ||
            columnKey === "dps_agreement" ||
            columnKey === "offerSubmission");

    const canScheduleMeeting = canWrite && columnKey === "new_opportunity";
    const isScheduled = columnKey === "scheduled";
    const isNoShow = canWrite && columnKey === "no_show";
    const canMarkNoShow =
        isScheduled && isMeetingOverdue(lead.meetingDate) && lead.meetingHeald !== "yes";
    const isFollowUpOverdue = isMeetingFollowUpOverdue({
        status: lead.status,
        meetingDate: lead.meetingDate,
        meetingHeald: lead.meetingHeald,
    });
    const canConfirmPresence =
        canWrite &&
        isScheduled &&
        !lead.isTransfer &&
        canConfirmMeetingPresence({
            status: lead.status,
            meetingDate: lead.meetingDate,
            isTransfer: lead.isTransfer,
        });
    const isPresenceConfirmed = lead.meetingPresenceConfirmed === true;
    const isPresenceConfirmationDue = isMeetingPresenceConfirmationDue({
        status: lead.status,
        meetingDate: lead.meetingDate,
        meetingPresenceConfirmed: lead.meetingPresenceConfirmed,
        isTransfer: lead.isTransfer,
    });
    const needsReschedule = lead.needsReschedule === true;
    const showDestructivePulse =
        lead.isLeadTimeBreached || isFollowUpOverdue || needsReschedule;
    const showCriticizedHighlight = lead.proposalReviewStatus === "criticized";

    const handleFinalizeClick = (e: MouseEvent) => {
        e.stopPropagation();
        onFinalizeContract?.(lead);
    };

    const handleScheduleClick = (e: MouseEvent) => {
        e.stopPropagation();
        onScheduleMeeting?.(lead);
    };

    const handleNoShowClick = (e: MouseEvent) => {
        e.stopPropagation();
        onNoShow?.(lead);
    };

    const handleResendInviteClick = (e: MouseEvent) => {
        e.stopPropagation();
        onResendScheduleInvite?.(lead);
    };

    const handleConfirmPresenceClick = (e: MouseEvent) => {
        e.stopPropagation();
        onConfirmMeetingPresence?.(lead);
    };

    const handleJoinMeeting = (e: MouseEvent) => {
        e.stopPropagation();
        if (!lead.meetingLink) return;
        const meetingWindow = window.open("about:blank", "_blank");
        if (!meetingWindow || !activeTeamId || !supabaseId) return;
        void getLeadMeetingPublicUrl({
            leadId: lead.id,
            supabaseId,
            teamId: activeTeamId,
        })
            .then((publicUrl) => {
                meetingWindow.location.href = publicUrl;
            })
            .catch((error) => {
                meetingWindow.close();
                toastUserError(error);
            });
    };

    const canDialLead =
        canWrite &&
        hasAccess(FEATURE_SLUGS.DIALER) &&
        Boolean((lead.phoneE164 ?? lead.phone)?.trim());

    const handleDialLeadClick = async (e: MouseEvent) => {
        e.stopPropagation();
        if (!activeTeamId || isDialingLead) return;
        setIsDialingLead(true);
        try {
            await startDialerLeadCall({ leadId: lead.id, teamId: activeTeamId });
            toast.success("Ligação iniciada pela discadora.");
            if (supabaseId) {
                router.push(`/${supabaseId}/discador/operador?origem=lead-card`);
            }
        } catch (error) {
            toastUserError(error);
        } finally {
            setIsDialingLead(false);
        }
    };

    const handleAttachmentClick = (e: MouseEvent) => {
        e.stopPropagation();
        handleCardClick(lead);
    };

    const formatMeetingDateTime = (value: string | null) => {
        if (!value) return null;
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return value;
        return formatIntimezone(date, "dd/MM/yyyy HH:mm", tz);
    };

    const sdrName = lead.assignee?.fullName?.trim() || null;
    const closerName = lead.closer?.fullName?.trim() || lead.closer?.email?.trim() || null;
    const hasDistinctCloser = Boolean(
        lead.closer &&
            closerName &&
            lead.closer.id !== lead.assignee?.id,
    );
    const hasMeetingInfo = Boolean(lead.meetingDate || lead.meetingNotes || closerName);

    const handleCopyLeadCode = async () => {
        try {
            await navigator.clipboard.writeText(lead.leadCode);
            toast.success("ID copiado");
        } catch (error) {
            console.error("Erro ao copiar ID do lead:", error);
            toast.error("Não foi possível copiar o ID");
            throw error;
        }
    };

    const hasAlerts =
        needsReschedule ||
        lead.isLeadTimeBreached ||
        isFollowUpOverdue ||
        (isScheduled && Boolean(lead.meetingDate) && !lead.isTransfer && (isPresenceConfirmed || isPresenceConfirmationDue));

    const cardNode = (
        <Card
            size="sm"
            onClick={() => handleCardClick(lead)}
            className={cn(
                "shrink-0 gap-2.5 bg-background/80 py-3 transition-shadow hover:shadow-md dark:bg-card",
                !isReadOnlyAccess && !isOverlay && "cursor-grab active:cursor-grabbing",
                showDestructivePulse && "border-destructive/70 ring-1 ring-destructive/40",
                showCriticizedHighlight &&
                    "border-semantic-danger-border bg-semantic-danger-surface/30 ring-1 ring-semantic-danger-border",
                !showDestructivePulse &&
                    isPresenceConfirmationDue &&
                    "border-semantic-warning/70 ring-1 ring-semantic-warning/40",
            )}
        >
            {hasHeaderInfo && (
                <CardHeader className="gap-1 px-3 pb-0">
                    {showName && (
                        <CardTitle className="text-sm font-semibold leading-snug text-foreground">
                            {lead.name}
                        </CardTitle>
                    )}
                    {showId && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="font-mono tabular-nums">ID: {lead.leadCode}</span>
                            {lead.isTransfer && (
                                <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">
                                    Transferência ativa
                                </Badge>
                            )}
                            <span
                                onPointerDown={stopDragPropagation}
                                onMouseDown={stopDragPropagation}
                                onClick={stopDragPropagation}
                            >
                                <ButtonCopy
                                    size="compact"
                                    label="Copiar ID do lead"
                                    onCopy={handleCopyLeadCode}
                                />
                            </span>
                        </div>
                    )}
                    {showEntryDate && (
                        <div className="flex flex-col gap-0.5 text-[11px] tabular-nums text-muted-foreground">
                            <span>Entrada: {formatDate(lead.createdAt, tz)}</span>
                            <span>Atualizado: {formatDate(lead.updatedAt, tz)}</span>
                        </div>
                    )}
                </CardHeader>
            )}

            <CardContent className="flex flex-col gap-2 px-3 py-0">
                {hasAlerts && (
                    <div className="flex flex-wrap items-center gap-1.5">
                        {needsReschedule && (
                            <Badge
                                variant="destructive"
                                className="gap-1 text-[11px] motion-safe:animate-pulse"
                                role="status"
                                data-testid="lead-needs-reschedule"
                            >
                                <CalendarClock className="size-3 shrink-0" aria-hidden="true" />
                                Remarcar urgente
                            </Badge>
                        )}
                        {lead.isLeadTimeBreached && (
                            <Badge variant="destructive" className="gap-1 text-[11px]">
                                <Clock className="size-3 shrink-0" aria-hidden="true" />
                                Lead a vencer
                            </Badge>
                        )}
                        {isFollowUpOverdue && (
                            <Badge variant="destructive" className="gap-1 text-[11px]">
                                <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
                                Confirme reunião (+3d)
                            </Badge>
                        )}
                        {isScheduled && lead.meetingDate && !lead.isTransfer && (
                            <>
                                {isPresenceConfirmed ? (
                                    <Badge
                                        variant="outline"
                                        className={cn("text-[11px]", getMeetingPresenceBadgeClass("confirmed"))}
                                    >
                                        <BadgeCheck data-icon="inline-start" />
                                        {getMeetingPresenceBadgeLabel("confirmed")}
                                    </Badge>
                                ) : isPresenceConfirmationDue ? (
                                    <Badge
                                        variant="outline"
                                        className={cn("text-[11px]", getMeetingPresenceBadgeClass("pending"))}
                                    >
                                        {getMeetingPresenceAlertLabel()}
                                    </Badge>
                                ) : null}
                            </>
                        )}
                    </div>
                )}

                {canScheduleMeeting && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full cursor-pointer"
                        onPointerDown={stopDragPropagation}
                        onMouseDown={stopDragPropagation}
                        onClick={handleScheduleClick}
                    >
                        <Calendar className="mr-2 size-4" />
                        {lead.isTransfer ? "Pré-agendar reunião" : "Agendar Reunião"}
                    </Button>
                )}

                {isNoShow && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full cursor-pointer"
                        onPointerDown={stopDragPropagation}
                        onMouseDown={stopDragPropagation}
                        onClick={handleScheduleClick}
                    >
                        <Calendar className="mr-2 size-4" />
                        Reagendar Reunião
                    </Button>
                )}

                {canWrite && isScheduled && lead.meetingDate && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full cursor-pointer"
                        onPointerDown={stopDragPropagation}
                        onMouseDown={stopDragPropagation}
                        onClick={handleResendInviteClick}
                    >
                        <Mail className="mr-2 size-4" />
                        Reenviar convite
                    </Button>
                )}

                {canConfirmPresence && !isPresenceConfirmed && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full cursor-pointer"
                        disabled={isConfirmingMeetingPresence}
                        onPointerDown={stopDragPropagation}
                        onMouseDown={stopDragPropagation}
                        onClick={handleConfirmPresenceClick}
                    >
                        {isConfirmingMeetingPresence ? (
                            <>
                                <Loader2 data-icon="inline-start" className="animate-spin" />
                                Confirmando...
                            </>
                        ) : (
                            <>
                                <BadgeCheck data-icon="inline-start" />
                                Confirmar agenda
                            </>
                        )}
                    </Button>
                )}

                {canMarkNoShow && (
                    <div className="flex flex-col gap-2">
                        {canWrite && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="w-full cursor-pointer"
                                onPointerDown={stopDragPropagation}
                                onMouseDown={stopDragPropagation}
                                onClick={handleNoShowClick}
                            >
                                Marcar No-show
                            </Button>
                        )}
                        {lead.meetingLink && hasAccess(FEATURE_SLUGS.ANTI_NO_SHOW) && (
                            <Button
                                type="button"
                                size="sm"
                                variant="default"
                                className="w-full cursor-pointer"
                                onPointerDown={stopDragPropagation}
                                onMouseDown={stopDragPropagation}
                                onClick={handleJoinMeeting}
                            >
                                <Video className="mr-2 size-4" />
                                Ir para Reunião
                            </Button>
                        )}
                    </div>
                )}

                {canDialLead && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full max-lg:h-11 cursor-pointer"
                        disabled={isDialingLead}
                        onPointerDown={stopDragPropagation}
                        onMouseDown={stopDragPropagation}
                        onClick={handleDialLeadClick}
                        aria-label={`Ligar para ${lead.name}`}
                    >
                        {isDialingLead ? (
                            <>
                                <Loader2 data-icon="inline-start" className="animate-spin" />
                                Ligando...
                            </>
                        ) : (
                            <>
                                <PhoneCall data-icon="inline-start" />
                                Ligar
                            </>
                        )}
                    </Button>
                )}

                {canFinalizeContract && (
                    <Button
                        type="button"
                        size="sm"
                        variant="default"
                        className="w-full cursor-pointer"
                        onPointerDown={stopDragPropagation}
                        onMouseDown={stopDragPropagation}
                        onClick={handleFinalizeClick}
                    >
                        <CheckCircle className="mr-2 size-4" />
                        Fechar Contrato
                    </Button>
                )}

                {showMeetingInfo && hasMeetingInfo && (
                    <div className="space-y-1.5 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                        <div className="font-semibold text-foreground">
                            Informações de agendamento
                        </div>
                        {lead.meetingDate && (
                            <div>Data e horário: {formatMeetingDateTime(lead.meetingDate)}</div>
                        )}
                        {lead.meetingNotes && <div>Observações: {lead.meetingNotes}</div>}
                        {closerName && <div>Closer: {closerName}</div>}
                    </div>
                )}

                {isPresenceConfirmationDue && (
                    <div className="rounded-md bg-semantic-warning-surface px-2 py-1 text-[11px] font-medium text-semantic-warning">
                        Confirme com o lead a presença na reunião antes do horário marcado.
                    </div>
                )}

                {showNotesSection && (
                    <div className="space-y-1 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                        <div className="font-semibold text-foreground">Observações</div>
                        <div className="whitespace-pre-line break-words">{notesValue}</div>
                    </div>
                )}
            </CardContent>

            <CardFooter className="flex w-full items-center justify-between gap-2 border-t border-border/40 px-3 pt-2 pb-0">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                    {lead.assignee ? (
                        <div
                            className="flex min-w-0 items-center gap-1.5"
                            title={sdrName ? `SDR: ${sdrName}` : "SDR"}
                        >
                            <Avatar className="size-5 shrink-0">
                                <AvatarImage
                                    src={lead.assignee.avatarUrl || ""}
                                    alt={sdrName || "SDR"}
                                />
                                <AvatarFallback className="text-[11px]">
                                    {getInitials(lead.assignee.fullName)}
                                </AvatarFallback>
                            </Avatar>
                            <span className="truncate text-xs text-muted-foreground">
                                {sdrName || "SDR"}
                            </span>
                        </div>
                    ) : (
                        <span className="text-xs text-muted-foreground">Sem SDR</span>
                    )}

                    {hasDistinctCloser && lead.closer ? (
                        <div
                            className="flex min-w-0 items-center gap-1.5"
                            title={`Closer: ${closerName}`}
                        >
                            <Avatar className="size-5 shrink-0">
                                <AvatarImage
                                    src={lead.closer.avatarUrl || ""}
                                    alt={closerName || "Closer"}
                                />
                                <AvatarFallback className="text-[11px]">
                                    {getInitials(lead.closer.fullName || lead.closer.email)}
                                </AvatarFallback>
                            </Avatar>
                            <span className="truncate text-xs text-muted-foreground">
                                {closerName}
                            </span>
                        </div>
                    ) : null}
                </div>

                {attachmentCount > 0 ? (
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="relative size-7 shrink-0 cursor-pointer p-0 hover:bg-accent/50"
                        onPointerDown={stopDragPropagation}
                        onMouseDown={stopDragPropagation}
                        onClick={handleAttachmentClick}
                        title={`${attachmentCount} anexo${attachmentCount > 1 ? "s" : ""}`}
                    >
                        <Paperclip animateOnHover className="size-3.5" />
                        <Badge
                            variant="secondary"
                            className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center p-0 text-[11px]"
                        >
                            {attachmentCount}
                        </Badge>
                    </Button>
                ) : null}
            </CardFooter>
        </Card>
    );

    if (isOverlay) {
        return cardNode;
    }

    return (
        <KanbanItem value={lead.id} disabled={isReadOnlyAccess} asChild>
            <KanbanItemHandle cursor={!isReadOnlyAccess} asChild>
                {cardNode}
            </KanbanItemHandle>
        </KanbanItem>
    );
}

export const LeadCard = memo(LeadCardComponent);
