"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/reui/button";
import { formatIntimezone } from "@/lib/dates";
import { CalendarDays, Check, CircleHelp, ExternalLink, X } from "lucide-react";
import { usePublicScheduleShareContext } from "../context/PublicScheduleShareContext";
import type { PublicScheduleShareData } from "../services/IPublicScheduleShareService";

export function PublicMeetingContainer() {
  const {
    status,
    data,
    error,
    refresh,
    trackInteraction,
    submitRsvp,
    rsvpSubmitting,
    rsvpError,
  } = usePublicScheduleShareContext();

  return (
    <PublicMeetingView
      status={status}
      data={data}
      error={error}
      onRetry={refresh}
      onInteraction={trackInteraction}
      onRsvp={submitRsvp}
      rsvpSubmitting={rsvpSubmitting}
      rsvpError={rsvpError}
    />
  );
}

export function PublicMeetingView({
  status,
  data,
  error,
  onRetry,
  onInteraction,
  onRsvp,
  rsvpSubmitting = false,
  rsvpError = null,
}: {
  status: "loading" | "ready" | "error";
  data: PublicScheduleShareData | null;
  error: string | null;
  onRetry: () => Promise<void>;
  onInteraction?: (eventType: "open" | "click") => Promise<void>;
  onRsvp?: (response: "yes" | "maybe" | "no") => Promise<void>;
  rsvpSubmitting?: boolean;
  rsvpError?: string | null;
}) {
  const [timeLeft, setTimeLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!data?.availableAt) return;
    const tick = () => setTimeLeft(new Date(data.availableAt).getTime() - Date.now());
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [data?.availableAt]);

  const countdown = timeLeft === null
    ? "Verificando disponibilidade..."
    : timeLeft <= 0
      ? data?.joinAllowed
        ? "A reunião está pronta para começar."
        : "O link de entrada ainda não está disponível."
      : `Faltam ${formatCountdown(timeLeft)} para a reunião.`;

  return (
    <main className="public-form-page flex min-h-screen flex-col bg-background text-foreground">
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <section aria-labelledby="meeting-title" className="w-full max-w-xl">
          {status === "loading" && (
            <p role="status" className="text-center text-sm text-muted-foreground">
              Carregando informações da reunião...
            </p>
          )}

          {status === "error" && (
            <div className="flex flex-col items-center gap-4 text-center">
              <h1 className="font-display text-2xl font-semibold">Link indisponível</h1>
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button type="button" variant="outline" onClick={() => void onRetry()}>
                Tentar novamente
              </Button>
            </div>
          )}

          {status === "ready" && data && (
            <div className="flex flex-col gap-8">
              <header className="flex flex-col gap-3 text-center">
                <Badge variant="outline" className="mx-auto w-fit">
                  {data.joinAllowed ? "Reunião pronta" : "Convite enviado"}
                </Badge>
                <p className="text-sm text-muted-foreground">Olá, {data.leadName}</p>
                <h1 className="font-display text-3xl font-semibold tracking-tight">
                  Sua reunião está agendada
                </h1>
                <h2 id="meeting-title" className="font-display text-xl font-semibold tracking-tight">
                  {data.meetingTitle}
                </h2>
                <p className="text-base text-muted-foreground">
                  {formatIntimezone(new Date(data.meetingDate), "EEEE, dd 'de' MMMM 'às' HH:mm", data.timezone)}
                  <span className="block text-sm">{data.timezone}</span>
                </p>
              </header>

              {data.canRespondToRsvp && (
                <section aria-labelledby="rsvp-title" className="flex flex-col gap-3">
                  <h2 id="rsvp-title" className="text-center text-base font-semibold">
                    Você vai participar?
                  </h2>
                  <div className="grid gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 justify-start"
                      aria-pressed={data.rsvpStatus === "yes"}
                      disabled={rsvpSubmitting}
                      onClick={() => void onRsvp?.("yes")}
                    >
                      <Check data-icon="inline-start" />
                      Sim, estarei
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 justify-start"
                      aria-pressed={data.rsvpStatus === "maybe"}
                      disabled={rsvpSubmitting}
                      onClick={() => void onRsvp?.("maybe")}
                    >
                      <CircleHelp data-icon="inline-start" />
                      Talvez
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 justify-start"
                      aria-pressed={data.rsvpStatus === "no"}
                      disabled={rsvpSubmitting}
                      onClick={() => void onRsvp?.("no")}
                    >
                      <X data-icon="inline-start" />
                      Não poderei
                    </Button>
                  </div>
                  {rsvpSubmitting && <p role="status" className="text-sm text-muted-foreground">Registrando sua resposta…</p>}
                  {rsvpError && <p role="alert" className="text-sm text-destructive">{rsvpError}</p>}
                  {data.rsvpStatus && !rsvpSubmitting && (
                    <p role="status" className="text-center text-sm text-muted-foreground">
                      Resposta registrada: {formatRsvpStatus(data.rsvpStatus)}.
                    </p>
                  )}
                  <p className="text-center text-xs text-muted-foreground">
                    A atualização do convite do Google Calendar pode levar alguns instantes.
                  </p>
                </section>
              )}

              <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-card p-6 text-center shadow-sm">
                <p aria-live="polite" className="text-sm text-muted-foreground">{countdown}</p>
                <Button
                  type="button"
                  className="w-full rounded-2xl"
                  disabled={!data.joinAllowed || !data.meetingLink}
                  asChild={data.joinAllowed && !!data.meetingLink}
                >
                  {data.joinAllowed && data.meetingLink ? (
                    <a href={data.meetingLink} target="_blank" rel="noreferrer" onClick={() => void onInteraction?.("click")}>
                      <ExternalLink data-icon="inline-end" />
                      Entrar na reunião
                    </a>
                  ) : (
                    <span>Entrar na reunião</span>
                  )}
                </Button>
              </div>

              {data.calendarEventUrl ? (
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
                <p className="text-center text-sm text-muted-foreground">
                  Para aceitar ou recusar, use o convite da reunião recebido por e-mail.
                </p>
              )}
              {data.calendarEventUrl && !data.canRespondToRsvp && (
                <p className="text-center text-sm text-muted-foreground">
                  Para aceitar ou recusar, use o convite da reunião recebido por e-mail.
                </p>
              )}
            </div>
          )}
        </section>
      </div>
      <footer className="px-4 py-5 text-center text-xs text-muted-foreground">
        Made with 🧡 by Corretor Studio
      </footer>
    </main>
  );
}

function formatRsvpStatus(status: "yes" | "maybe" | "no"): string {
  switch (status) {
    case "yes":
      return "sim, estarei";
    case "maybe":
      return "talvez";
    case "no":
      return "não poderei";
  }
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours && `${hours}h`, minutes && `${minutes}min`, `${seconds}seg`]
    .filter(Boolean)
    .join(" ");
}
