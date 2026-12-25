"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import {
  BadgeCheck,
  CalendarIcon,
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  XCircle,
} from "lucide-react"
import type { Lead } from "@/app/[supabaseId]/board/features/context/BoardTypes"
import { useTeamContext } from "@/app/context/TeamContext"
import { useUserContext } from "@/app/context/UserContext"
import { TaskCard, type TaskItem } from "@/components/task-card"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Separator } from "@/components/reui/separator"
import { Skeleton } from "@/components/reui/skeleton"
import { formatIntimezone } from "@/lib/dates"
import {
  getMeetingPresenceAlertLabel,
  getMeetingPresenceBadgeClass,
  getMeetingPresenceBadgeLabel,
  isMeetingFollowUpOverdue,
  isMeetingPresenceConfirmationDue,
} from "@/lib/lead-meeting"
import { getLeadStatusLabel } from "@/lib/lead-status"
import { cn } from "@/lib/utils"
import { MeetingCardActions } from "../container/MeetingCardActions"
import { useCalendarContext } from "../context/CalendarContext"
import type { CalendarDisplayItem } from "../context/CalendarTypes"
import type { AttendeeRole, ScheduleAttendee } from "../services/ICalendarService"
import { getCloserLabel } from "../utils/calendarHelpers"
import { getLeadMeetingPublicUrl } from "@/app/[supabaseId]/components/lead-meeting-public-url"
import { hasMeetingStarted } from "@/lib/lead-meeting"
import { toastUserError } from "@/lib/ui/to-user-toast-message"

const RSVP_LABEL: Record<ScheduleAttendee["responseStatus"], string> = {
  accepted: "Confirmado",
  declined: "Recusou",
  tentative: "Talvez",
  needsAction: "Aguardando",
}

const ROLE_LABEL: Record<AttendeeRole, string> = {
  closer: "Closer",
  sdr: "SDR",
  lead: "Lead",
  extra: "Convidado",
}

const RSVP_COLOR: Record<ScheduleAttendee["responseStatus"], string> = {
  accepted:
    "border-semantic-success-border bg-semantic-success-surface text-semantic-success",
  declined:
    "border-semantic-danger-border bg-semantic-danger-surface text-semantic-danger",
  tentative:
    "border-semantic-warning-border bg-semantic-warning-surface text-semantic-warning",
  needsAction: "border-muted-foreground/40 bg-transparent text-muted-foreground",
}

const RSVP_ICON: Record<ScheduleAttendee["responseStatus"], React.ElementType> = {
  accepted: CheckCircle2,
  declined: XCircle,
  tentative: HelpCircle,
  needsAction: Clock,
}

type CalendarEventDetailDialogProps = {
  item: CalendarDisplayItem | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onOpenLead: (lead: Lead) => void
  onRescheduleLead: (lead: Lead) => void
  onRequestCancelLead: (lead: Lead) => void
  onEditTask: (task: TaskItem) => void
}

export function CalendarEventDetailDialog({
  item,
  open,
  onOpenChange,
  onOpenLead,
  onRescheduleLead,
  onRequestCancelLead,
  onEditTask,
}: CalendarEventDetailDialogProps) {
  const params = useParams()
  const supabaseId = params.supabaseId as string | undefined
  const { activeTeamId } = useTeamContext()
  const { user } = useUserContext()
  const {
    tz,
    closersById,
    attendeesByLead,
    attendeesLoading,
    meetingHealdSavingId,
    meetingPresenceConfirmSavingId,
    canToggleMeetingHeald,
    canConfirmPresenceForLead,
    fetchAttendeesForLead,
    handleToggleMeetingHeald,
    handleConfirmMeetingPresence,
    handleMarkNoShow,
    refreshTasks,
    findLeadForTask,
  } = useCalendarContext()

  const meetingLead =
    item?.kind === "lead-event" && item.event.type === "meeting"
      ? item.event.lead
      : null

  const handleJoinMeeting = async (lead: Lead) => {
    const meetingWindow = window.open("about:blank", "_blank")
    if (!meetingWindow || !supabaseId || !activeTeamId) return
    try {
      const publicUrl = await getLeadMeetingPublicUrl({
        leadId: lead.id,
        supabaseId,
        teamId: activeTeamId,
      })
      meetingWindow.location.href = publicUrl
    } catch (error) {
      meetingWindow.close()
      toastUserError(error)
    }
  }

  React.useEffect(() => {
    if (open && meetingLead) {
      void fetchAttendeesForLead(meetingLead)
    }
  }, [open, meetingLead, fetchAttendeesForLead])

  if (!item) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-6">
            <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{item.title}</span>
          </DialogTitle>
          <DialogDescription>
            {item.kind === "task"
              ? "Detalhes da tarefa vinculada ao lead"
              : item.event.type === "meeting"
                ? "Detalhes da reunião e confirmações"
                : item.event.type === "future_sale"
                  ? "Lembrete de follow-up do lead"
                  : "Alerta de lead time vencido"}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto py-1">
          {item.kind === "task" ? (
            <TaskCard
              task={item.task}
              currentProfileId={user?.id ?? ""}
              supabaseId={supabaseId ?? ""}
              activeTeamId={activeTeamId ?? ""}
              tz={tz}
              onStatusUpdated={() => {
                void refreshTasks()
              }}
              onCanceled={() => {
                void refreshTasks()
                onOpenChange(false)
              }}
              onEdit={(selectedTask) => {
                onOpenChange(false)
                onEditTask(selectedTask)
              }}
              onCardClick={(selectedTask) => {
                const lead = findLeadForTask(selectedTask)
                if (!lead) return
                onOpenChange(false)
                onOpenLead(lead)
              }}
            />
          ) : item.event.type === "meeting" ? (
            (() => {
              const { lead, date: meetingStart } = item.event
              const meetingEnd = new Date(
                meetingStart.getTime() + 30 * 60 * 1000
              )
              const closerLabel = getCloserLabel(lead, closersById)
              const isCanceled = lead.status === "no_show"
              const isOverdue = isMeetingFollowUpOverdue({
                status: lead.status,
                meetingDate: meetingStart,
                meetingHeald: lead.meetingHeald,
              })
              const isPresenceConfirmed = lead.meetingPresenceConfirmed === true
              const isPresenceConfirmationDue =
                !lead.isTransfer &&
                isMeetingPresenceConfirmationDue({
                  status: lead.status,
                  meetingDate: meetingStart,
                  meetingPresenceConfirmed: lead.meetingPresenceConfirmed,
                  isTransfer: lead.isTransfer,
                })
              const canConfirmPresence =
                !lead.isTransfer && canConfirmPresenceForLead(lead)
              const entry = attendeesByLead[lead.id]

              return (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {isPresenceConfirmed ? (
                      <Badge
                        variant="outline"
                        className={cn(getMeetingPresenceBadgeClass("confirmed"))}
                      >
                        <BadgeCheck className="size-3" />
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
                    {isOverdue && (
                      <Badge variant="default">Confirme a reunião</Badge>
                    )}
                    {isCanceled && (
                      <Badge
                        variant="outline"
                        className="border-semantic-danger-border text-semantic-danger"
                      >
                        Reunião cancelada
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-col gap-1 rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
                    <div>
                      <span className="font-medium text-foreground">Lead:</span>{" "}
                      {lead.name}{" "}
                      <span className="opacity-60">· {lead.leadCode}</span>
                    </div>
                    <div className={cn(isCanceled && "line-through")}>
                      <span className="font-medium text-foreground">
                        Horário:
                      </span>{" "}
                      {formatIntimezone(meetingStart, "dd/MM/yyyy HH:mm", tz)} –{" "}
                      {formatIntimezone(meetingEnd, "HH:mm", tz)}
                    </div>
                    <div className={cn(isCanceled && "line-through")}>
                      <span className="font-medium text-foreground">
                        Closer:
                      </span>{" "}
                      {closerLabel}
                    </div>
                  </div>

                  <p className="text-sm text-muted-foreground">
                    {lead.meetingNotes || `Reunião agendada com ${lead.name}`}
                  </p>

                  {lead.meetingLink && (
                    <Button
                      type="button"
                      variant="outline"
                      className="w-fit"
                      onClick={() => void handleJoinMeeting(lead)}
                    >
                      <ExternalLink data-icon="inline-start" />
                      Entrar na reunião
                    </Button>
                  )}

                  <Separator />

                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Convites
                    </span>
                    {attendeesLoading && entry === undefined ? (
                      <div className="flex flex-wrap gap-1.5">
                        {[1, 2, 3].map((i) => (
                          <Skeleton key={i} className="h-6 w-24 rounded-full" />
                        ))}
                      </div>
                    ) : entry?.attendees?.length ? (
                      <div className="flex flex-wrap gap-1.5">
                        {entry.attendees.map((attendee) => {
                          const Icon = RSVP_ICON[attendee.responseStatus]
                          return (
                            <span
                              key={attendee.email}
                              title={attendee.email}
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none",
                                RSVP_COLOR[attendee.responseStatus]
                              )}
                            >
                              <Icon className="size-3 shrink-0" />
                              <span className="opacity-60">
                                {ROLE_LABEL[attendee.role]}
                              </span>
                              <span>
                                {attendee.displayName ??
                                  attendee.email.split("@")[0]}
                              </span>
                              <span className="opacity-40">·</span>
                              <span>{RSVP_LABEL[attendee.responseStatus]}</span>
                            </span>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Nenhum convidado registrado.
                      </p>
                    )}
                  </div>

                  {!isCanceled && (
                    <>
                      <Separator />
                      <div className="flex flex-wrap items-center gap-2">
                        <MeetingCardActions
                          isOverdue={isOverdue}
                          confirmPresence={
                            canConfirmPresence && !isPresenceConfirmed
                              ? {
                                  saving:
                                    meetingPresenceConfirmSavingId === lead.id,
                                  onClick: () =>
                                    void handleConfirmMeetingPresence(lead),
                                }
                              : undefined
                          }
                          meetingHeld={
                            lead.status === "scheduled" &&
                            canToggleMeetingHeald &&
                            hasMeetingStarted(lead.meetingDate)
                              ? {
                                  held: lead.meetingHeald === "yes",
                                  saving: meetingHealdSavingId === lead.id,
                                  onClick: () =>
                                    void handleToggleMeetingHeald(
                                      lead,
                                      lead.meetingHeald !== "yes"
                                    ),
                                }
                              : undefined
                          }
                          onReschedule={() => {
                            onOpenChange(false)
                            onRescheduleLead(lead)
                          }}
                          onNoShow={() => {
                            void handleMarkNoShow(lead)
                            onOpenChange(false)
                          }}
                          onCancel={() => {
                            onOpenChange(false)
                            onRequestCancelLead(lead)
                          }}
                        />
                      </div>
                    </>
                  )}
                </div>
              )
            })()
          ) : (
            <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-3 text-sm text-muted-foreground">
              <div>
                <span className="font-medium text-foreground">Lead:</span>{" "}
                {item.event.lead.name}{" "}
                <span className="opacity-60">· {item.event.lead.leadCode}</span>
              </div>
              <div>
                <span className="font-medium text-foreground">Data:</span>{" "}
                {formatIntimezone(item.event.date, "dd/MM/yyyy HH:mm", tz)}
              </div>
              {item.event.type === "future_sale" ? (
                <p>
                  Comentários:{" "}
                  {item.event.lead.followUpNotes?.trim() || "Sem comentários."}
                </p>
              ) : (
                <p>
                  Este lead ultrapassou o tempo máximo configurado para o status{" "}
                  <strong>
                    {item.event.lead.status
                      ? getLeadStatusLabel(item.event.lead.status)
                      : "Rascunho"}
                  </strong>
                  .
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          {item.kind === "lead-event" && (
            <Button
              type="button"
              variant="outline"
              className="max-lg:h-11"
              onClick={() => {
                onOpenChange(false)
                onOpenLead(item.event.lead)
              }}
            >
              <ExternalLink data-icon="inline-start" />
              Abrir lead
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            className="max-lg:h-11"
            onClick={() => onOpenChange(false)}
          >
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
