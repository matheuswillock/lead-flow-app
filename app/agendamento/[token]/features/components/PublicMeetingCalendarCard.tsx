"use client";

import { Button } from "@/components/reui/button";
import { formatIntimezone } from "@/lib/dates";
import { isStudioMeetUrl } from "@/lib/studio-meet/room-rules";
import { CalendarDays, ExternalLink } from "lucide-react";
import type { PublicScheduleShareData } from "../services/IPublicScheduleShareService";

type PublicMeetingCalendarCardProps = {
  id?: string;
  data: PublicScheduleShareData;
  countdown: string;
  showCalendarLink?: boolean;
  onInteraction?: (eventType: "open" | "click") => Promise<void>;
};

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function getMeetingLocationLabel(data: PublicScheduleShareData): string {
  if (data.meetingType !== "online") {
    return "Reunião presencial";
  }
  const link = data.meetingLink ?? "";
  if (isStudioMeetUrl(link)) {
    return "Pelo Corretor Studio Meet";
  }
  if (link.includes("meet.google.com")) {
    return "Pelo Google Meet";
  }
  return "Reunião online";
}

export function PublicMeetingCalendarCard({
  id,
  data,
  countdown,
  showCalendarLink = true,
  onInteraction,
}: PublicMeetingCalendarCardProps) {
  const meetingDate = new Date(data.meetingDate);
  const monthLabel = capitalizeFirst(formatIntimezone(meetingDate, "MMMM", data.timezone));
  const dayNumber = formatIntimezone(meetingDate, "dd", data.timezone);
  const weekdayLabel = formatIntimezone(meetingDate, "EEEE", data.timezone);
  const timeFormatted = formatIntimezone(meetingDate, "HH'h'mm", data.timezone);
  const canJoin = data.joinAllowed && !!data.meetingLink;

  return (
    <div
      id={id}
      className="flex w-full flex-col gap-5 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-7"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex w-full shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-background text-center sm:w-28">
          <div className="bg-foreground px-3 py-1.5 text-xs font-semibold tracking-wide text-background">
            {monthLabel}
          </div>
          <div className="flex flex-col items-center justify-center px-3 py-3">
            <span className="font-display text-4xl font-light leading-none tracking-tight text-foreground">
              {dayNumber}
            </span>
            <span className="mt-1.5 text-xs text-muted-foreground">{weekdayLabel}</span>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1 text-left">
          <p className="text-sm leading-snug text-muted-foreground">
            <span className="font-medium text-foreground">{data.leadName}</span>, seu diagnóstico com nosso Especialista
          </p>
          <p className="font-display text-3xl font-light tracking-tight text-foreground sm:text-4xl">
            {timeFormatted}
          </p>
          <p className="text-xs text-muted-foreground">
            {getMeetingLocationLabel(data)} · {data.timezone}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <p aria-live="polite" className="text-center text-xs font-medium text-muted-foreground">
          {countdown}
        </p>

        <Button
          type="button"
          className="min-h-12 w-full rounded-full text-sm font-semibold"
          disabled={!canJoin}
          asChild={canJoin}
        >
          {canJoin ? (
            <a
              href={data.meetingLink!}
              target="_blank"
              rel="noreferrer"
              onClick={() => void onInteraction?.("click")}
            >
              Participar da reunião
              <ExternalLink data-icon="inline-end" />
            </a>
          ) : (
            <span>Participar da reunião</span>
          )}
        </Button>

        {showCalendarLink && (
          data.calendarEventUrl ? (
            <a
              className="inline-flex min-h-11 items-center justify-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              href={data.calendarEventUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => void onInteraction?.("click")}
            >
              <CalendarDays size={16} />
              Ver evento no Google Calendar
            </a>
          ) : (
            <p className="text-center text-xs text-muted-foreground">
              Para aceitar ou recusar, use o convite da reunião recebido por e-mail.
            </p>
          )
        )}
        {showCalendarLink && data.calendarEventUrl && !data.canRespondToRsvp && (
          <p className="text-center text-xs text-muted-foreground">
            Para aceitar ou recusar, use o convite da reunião recebido por e-mail.
          </p>
        )}
      </div>
    </div>
  );
}
