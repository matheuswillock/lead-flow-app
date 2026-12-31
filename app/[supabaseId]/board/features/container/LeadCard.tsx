"use client";

import { memo, useState } from "react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/reui/card";
import { Button } from "@/components/reui/button";
import { formatDate } from "../context/BoardContext";
import { ColumnKey } from "../context/BoardTypes";
import { AvatarFallback, AvatarImage, Avatar } from "@/components/reui/avatar";
import { LeadResponseDTO } from "@/app/api/v1/leads/DTO/leadResponseDTO";
import { CheckCircle, Calendar, CalendarClock, Video, Mail, BadgeCheck, Loader2, PhoneCall } from "lucide-react";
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
import { formatIntimezone } from "@/lib/dates"
import { getInitials } from "@/lib/initials"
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
    handleCardMouseDown: () => void;
    handleCardDragStart: (e: React.DragEvent, leadId: string, from: ColumnKey) => void;
    handleCardClick: (lead: LeadResponseDTO) => void;
    onFinalizeContract?: (lead: LeadResponseDTO) => void;
    onScheduleMeeting?: (lead: LeadResponseDTO) => void;
    onNoShow?: (lead: LeadResponseDTO) => void;
    onResendScheduleInvite?: (lead: LeadResponseDTO) => void;
    onConfirmMeetingPresence?: (lead: LeadResponseDTO) => void;
    isConfirmingMeetingPresence?: boolean;
    attachmentCount?: number;
}

function LeadCardComponent({
    lead,
    columnKey,
    handleCardMouseDown,
    handleCardDragStart,
    handleCardClick,
    onFinalizeContract,
    onScheduleMeeting,
    onNoShow,
    onResendScheduleInvite,
    onConfirmMeetingPresence,
    isConfirmingMeetingPresence = false,
    attachmentCount = 0,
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

    // Verifica se o lead está em uma coluna que permite finalizar contrato
    // Em somente leitura nenhuma ação de escrita aparece no cartão.
    const canWrite = !isReadOnlyAccess;
    const canFinalizeContract = canWrite && (columnKey === 'invoicePayment' ||
                                columnKey === 'dps_agreement' ||
                                columnKey === 'offerSubmission');

    // Verifica se o lead está na coluna de nova oportunidade (pode agendar)
    const canScheduleMeeting = canWrite && columnKey === 'new_opportunity';
    const isScheduled = columnKey === 'scheduled';
    const isNoShow = canWrite && columnKey === 'no_show';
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

    const handleFinalizeClick = (e: React.MouseEvent) => {
        e.stopPropagation(); // Evita que o card seja clicado
        if (onFinalizeContract) {
            onFinalizeContract(lead);
        }
    };

    const handleScheduleClick = (e: React.MouseEvent) => {
        e.stopPropagation(); // Evita que o card seja clicado
        if (onScheduleMeeting) {
            onScheduleMeeting(lead);
        }
    };

    const handleNoShowClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (onNoShow) {
            onNoShow(lead);
        }
    };

    const handleResendInviteClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (onResendScheduleInvite) {
            onResendScheduleInvite(lead);
        }
    };

    const handleConfirmPresenceClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (onConfirmMeetingPresence) {
            onConfirmMeetingPresence(lead);
        }
    };

    const handleJoinMeeting = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!lead.meetingLink) return;
        const meetingWindow = window.open("about:blank", "_blank");
        if (!meetingWindow || !activeTeamId || !supabaseId) return;
        void getLeadMeetingPublicUrl({
            leadId: lead.id,
            supabaseId,
            teamId: activeTeamId,
        }).then((publicUrl) => {
            meetingWindow.location.href = publicUrl;
        }).catch((error) => {
            meetingWindow.close();
            toastUserError(error);
        });
    };

    const canDialLead =
        canWrite &&
        hasAccess(FEATURE_SLUGS.DIALER) &&
        Boolean((lead.phoneE164 ?? lead.phone)?.trim());

    const handleDialLeadClick = async (e: React.MouseEvent) => {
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

    const handleAttachmentClick = (e: React.MouseEvent) => {
        e.stopPropagation(); // Evita que o card seja clicado
        handleCardClick(lead); // Abre o dialog para ver/adicionar anexos
    };

    const formatMeetingDateTime = (value: string | null) => {
        if (!value) return null;
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return value;
        return formatIntimezone(date, "dd/MM/yyyy HH:mm", tz);
    };

    const closerName = lead.closer?.fullName || lead.closer?.email;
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


    return (
        <Card
            key={lead.id}
            draggable={!isReadOnlyAccess}
            onMouseDown={handleCardMouseDown}
            onDragStart={(e) => handleCardDragStart(e, lead.id, columnKey)}
            onClick={() => handleCardClick(lead)}
            className={cn(
                "cursor-grab active:cursor-grabbing hover:shadow-md transition-shadow bg-accent m-0",
                showDestructivePulse &&
                    "border-destructive/70 ring-1 ring-destructive/40",
                showCriticizedHighlight &&
                    "border-semantic-danger-border bg-semantic-danger-surface/30 ring-1 ring-semantic-danger-border",
                !showDestructivePulse &&
                    isPresenceConfirmationDue &&
                    "border-semantic-warning/70 ring-1 ring-semantic-warning/40"
            )}
        >
            {hasHeaderInfo && (
                <CardHeader>
                    {showName && (
                        <CardTitle className="text-base font-semibold leading-tight">
                            {lead.name}
                        </CardTitle>
                    )}
                    {showId && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-accent-foreground">
                            <span>ID: {lead.leadCode}</span>
                            {lead.isTransfer && (
                                <Badge variant="secondary">Transferência ativa</Badge>
                            )}
                            {/* Evita abrir o lead ao copiar o ID. */}
                            <span onClick={(e) => e.stopPropagation()}>
                                <ButtonCopy size="compact" label="Copiar ID do lead" onCopy={handleCopyLeadCode} />
                            </span>
                        </div>
                    )}
                    {showEntryDate && (
                        <div className="mt-1 text-xs text-accent-foreground">
                            Entrada: {formatDate(lead.createdAt, tz)}
                        </div>
                    )}
                    {showEntryDate && (
                        <div className="mt-1 text-xs text-accent-foreground">
                            Atualizado: {formatDate(lead.updatedAt, tz)}
                        </div>
                    )}
                </CardHeader>
            )}
            <CardContent className="flex flex-col gap-2">
                {needsReschedule && (
                    // SPEC 11 (DA9, B-E4): alerta legível sem cor (ícone + texto). A animação é um pulso
                    // lento (ciclo de 2 s, bem abaixo do limite de 3 piscadas por segundo do WCAG 2.3.1)
                    // e só roda para quem não pediu movimento reduzido.
                    <Badge
                        variant="destructive"
                        className="w-fit gap-1.5 motion-safe:animate-pulse"
                        role="status"
                        data-testid="lead-needs-reschedule"
                    >
                        <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
                        Remarcar urgente
                    </Badge>
                )}
                {isScheduled && lead.meetingDate && !lead.isTransfer && (
                    <div className="flex flex-wrap items-center gap-2">
                        {isPresenceConfirmed ? (
                            <Badge
                                variant="outline"
                                className={cn(getMeetingPresenceBadgeClass("confirmed"))}
                            >
                                <BadgeCheck data-icon="inline-start" />
                                {getMeetingPresenceBadgeLabel("confirmed")}
                            </Badge>
                        ) : isPresenceConfirmationDue ? (
                            <Badge
                                variant="outline"
                                className={cn(getMeetingPresenceBadgeClass("pending"))}
                            >
                                {getMeetingPresenceAlertLabel()}
                            </Badge>
                        ) : null}
                    </div>
                )}
                {canScheduleMeeting && (
                    <Button
                        size="sm"
                        variant="outline"
                        className="w-full cursor-pointer"
                        onClick={handleScheduleClick}
                    >
                        <Calendar className="mr-2 h-4 w-4" />
                        {lead.isTransfer ? "Pré-agendar reunião" : "Agendar Reunião"}
                    </Button>
                )}
                {isNoShow && (
                    <Button
                        size="sm"
                        variant="outline"
                        className="w-full cursor-pointer"
                        onClick={handleScheduleClick}
                    >
                        <Calendar className="mr-2 h-4 w-4" />
                        Reagendar Reunião
                    </Button>
                )}
                {canWrite && isScheduled && lead.meetingDate && (
                    <Button
                        size="sm"
                        variant="outline"
                        className="w-full cursor-pointer"
                        onClick={handleResendInviteClick}
                    >
                        <Mail className="mr-2 h-4 w-4" />
                        Reenviar convite
                    </Button>
                )}
                {canConfirmPresence && !isPresenceConfirmed && (
                    <Button
                        size="sm"
                        variant="outline"
                        className="w-full cursor-pointer"
                        disabled={isConfirmingMeetingPresence}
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
                                size="sm"
                                variant="outline"
                                className="w-full cursor-pointer"
                                onClick={handleNoShowClick}
                            >
                                Marcar No-show
                            </Button>
                        )}
                        {lead.meetingLink && hasAccess(FEATURE_SLUGS.ANTI_NO_SHOW) && (
                            <Button
                                size="sm"
                                variant="default"
                                className="w-full cursor-pointer"
                                onClick={handleJoinMeeting}
                            >
                                <Video className="mr-2 h-4 w-4" />
                                Ir para Reunião
                            </Button>
                        )}
                    </div>
                )}
                {canDialLead && (
                    <Button
                        size="sm"
                        variant="outline"
                        className="w-full max-lg:h-11 cursor-pointer"
                        disabled={isDialingLead}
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
                        size="sm"
                        variant="default"
                        className="w-full cursor-pointer"
                        onClick={handleFinalizeClick}
                    >
                        <CheckCircle className="mr-2 h-4 w-4" />
                        Fechar Contrato
                    </Button>
                )}
                {showMeetingInfo && hasMeetingInfo && (
                    <div className="mt-3 pt-3 border-t border-border/60 text-xs text-accent-foreground space-y-3">
                        <div className="text-sm font-semibold text-foreground">Informações de agendamento</div>
                        {lead.meetingDate && (
                            <div>Data e horário: {formatMeetingDateTime(lead.meetingDate)}</div>
                        )}
                        {lead.meetingNotes && (
                            <div>Observações: {lead.meetingNotes}</div>
                        )}
                        {closerName && (
                            <div>Closer: {closerName}</div>
                        )}
                    </div>
                )}
                {lead.isLeadTimeBreached && (
                    <div className="mt-3 rounded-md bg-destructive/10 px-2 py-1 text-[11px] font-medium text-destructive">
                        Lead a vencer: tempo máximo neste status ultrapassado.
                    </div>
                )}
                {isFollowUpOverdue && (
                    <div className="mt-3 rounded-md bg-destructive/10 px-2 py-1 text-[11px] font-medium text-destructive">
                        Confirme a reunião: aguardando há mais de 3 dias.
                    </div>
                )}
                {isPresenceConfirmationDue && (
                    <div className="rounded-md bg-semantic-warning-surface px-2 py-1 text-[11px] font-medium text-semantic-warning">
                        Confirme com o lead a presença na reunião antes do horário marcado.
                    </div>
                )}
                {showNotesSection && (
                    <div className="mt-3 pt-3 border-t border-border/60 text-xs text-accent-foreground space-y-2">
                        <div className="text-sm font-semibold text-foreground">Observações</div>
                        <div className="whitespace-pre-line break-words">{notesValue}</div>
                    </div>
                )}
            </CardContent>
            <CardFooter className="w-full flex justify-between items-center">
                {attachmentCount > 0 && (
                    <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 relative cursor-pointer hover:bg-accent/50"
                        onClick={handleAttachmentClick}
                        title={`${attachmentCount} anexo${attachmentCount > 1 ? 's' : ''}`}
                    >
                        <Paperclip animateOnHover className="h-4 w-4" />
                        <Badge 
                            variant="secondary" 
                            className="absolute -top-1 -right-1 h-[18px] min-w-[18px] p-0 flex items-center justify-center text-[11px]"
                        >
                            {attachmentCount}
                        </Badge>
                    </Button>
                )}
                {attachmentCount === 0 && (
                    <div className="h-8 w-8" />
                )}
                <Avatar className="size-6">
                    <AvatarImage src={lead?.assignee?.avatarUrl || ""} alt={`@${lead?.assignee?.fullName || ""}`} />
                    <AvatarFallback>
                        {getInitials(lead?.assignee?.fullName)}
                    </AvatarFallback>
                </Avatar>
            </CardFooter>
        </Card>
    );
}

export const LeadCard = memo(LeadCardComponent);
