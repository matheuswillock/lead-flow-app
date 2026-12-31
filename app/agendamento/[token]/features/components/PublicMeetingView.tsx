"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/reui/button";
import { Check, CircleHelp, X } from "lucide-react";
import { usePublicScheduleShareContext } from "../context/PublicScheduleShareContext";
import type { PublicScheduleShareData } from "../services/IPublicScheduleShareService";
import { PublicMeetingCalendarCard } from "./PublicMeetingCalendarCard";
import { PublicMeetingLpSections } from "./PublicMeetingLpSections";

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

  useEffect(() => {
    if (status !== "ready" || !data?.leadName) return;
    const baseTitle = `Corretor Studio - ${data.leadName}`;
    if (timeLeft === null) {
      document.title = baseTitle;
      return;
    }
    if (timeLeft <= 0) {
      document.title = data.joinAllowed ? `${baseTitle} · Reunião pronta` : baseTitle;
      return;
    }
    document.title = `${baseTitle} · ${formatCompactCountdown(timeLeft)}`;
  }, [status, data?.leadName, data?.joinAllowed, timeLeft]);

  const countdown = timeLeft === null
    ? "Verificando disponibilidade..."
    : timeLeft <= 0
      ? data?.joinAllowed
        ? "A reunião está pronta para começar."
        : "O link de entrada ainda não está disponível."
      : `Faltam ${formatCountdown(timeLeft)} para a reunião.`;

  const canJoin = Boolean(data?.joinAllowed && data?.meetingLink);

  const scrollToCalendarCard = () => {
    document.getElementById("meeting-calendar-card")?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  };

  return (
    <main className="public-form-page flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border/60 bg-background/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <img
              src="/corretor-studio-icon.svg"
              alt="Corretor Studio"
              className="size-7 shrink-0"
            />
            <span className="font-display text-lg font-bold tracking-tight text-foreground">
              Corretor Studio<span className="text-primary">.</span>
            </span>
          </div>

          {status === "ready" && data && (
            canJoin ? (
              <Button type="button" variant="outline" className="min-h-11 rounded-full px-5" asChild>
                <a
                  href={data.meetingLink!}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => void onInteraction?.("click")}
                >
                  Participar da reunião
                </a>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 rounded-full px-5"
                onClick={scrollToCalendarCard}
              >
                Participar da reunião
              </Button>
            )
          )}
        </div>
      </header>

      {status === "loading" && (
        <div className="flex flex-1 items-center justify-center px-4 py-16">
          <p role="status" className="text-center text-sm text-muted-foreground">
            Carregando informações da reunião...
          </p>
        </div>
      )}

      {status === "error" && (
        <div className="flex flex-1 items-center justify-center px-4 py-16">
          <div className="flex max-w-md flex-col items-center gap-4 text-center">
            <h1 className="font-display text-2xl font-semibold">Link indisponível</h1>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button type="button" variant="outline" onClick={() => void onRetry()}>
              Tentar novamente
            </Button>
          </div>
        </div>
      )}

      {status === "ready" && data && (
        <div className="flex flex-1 flex-col">
          <section
            aria-labelledby="meeting-hero-title"
            className="mx-auto grid w-full max-w-5xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12"
          >
            <div className="flex flex-col gap-4 text-left">
              <h1
                id="meeting-hero-title"
                className="font-display text-4xl font-light leading-[1.08] tracking-tight text-foreground sm:text-5xl"
              >
                Plano de saúde de empresário{" "}
                <strong className="font-bold">se decide com estudo</strong>, não com tabela.
              </h1>
              <p className="text-base text-muted-foreground">
                {data.meetingTitle}
              </p>
            </div>

            <div className="flex flex-col gap-5">
              <PublicMeetingCalendarCard
                id="meeting-calendar-card"
                data={data}
                countdown={countdown}
                showCalendarLink
                onInteraction={onInteraction}
              />

              {data.canRespondToRsvp && (
                <section
                  aria-labelledby="rsvp-title"
                  className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 shadow-sm"
                >
                  <h2 id="rsvp-title" className="text-center text-sm font-semibold text-foreground">
                    Você vai participar?
                  </h2>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 justify-center"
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
                      className="min-h-11 justify-center"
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
                      className="min-h-11 justify-center"
                      aria-pressed={data.rsvpStatus === "no"}
                      disabled={rsvpSubmitting}
                      onClick={() => void onRsvp?.("no")}
                    >
                      <X data-icon="inline-start" />
                      Não poderei
                    </Button>
                  </div>
                  {rsvpSubmitting && (
                    <p role="status" className="text-center text-xs text-muted-foreground">
                      Registrando sua resposta…
                    </p>
                  )}
                  {rsvpError && (
                    <p role="alert" className="text-center text-xs text-destructive">
                      {rsvpError}
                    </p>
                  )}
                  {data.rsvpStatus && !rsvpSubmitting && (
                    <p role="status" className="text-center text-xs text-muted-foreground">
                      Resposta registrada: {formatRsvpStatus(data.rsvpStatus)}.
                    </p>
                  )}
                </section>
              )}
            </div>
          </section>

          <PublicMeetingLpSections
            data={data}
            countdown={countdown}
            onJoinAction={scrollToCalendarCard}
            onInteraction={onInteraction}
          />
        </div>
      )}

      <footer className="border-t border-border/60 px-4 py-6 text-center text-xs text-muted-foreground">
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

function formatCompactCountdown(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [
    hours > 0 ? `${hours}h` : null,
    `${String(minutes).padStart(2, "0")}m`,
    `${String(seconds).padStart(2, "0")}s`,
  ]
    .filter(Boolean)
    .join(" ");
}
