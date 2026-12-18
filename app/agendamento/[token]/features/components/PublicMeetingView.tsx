"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/reui/button";
import { formatIntimezone } from "@/lib/dates";
import { CalendarDays, ExternalLink } from "lucide-react";
import { usePublicScheduleShareContext } from "../context/PublicScheduleShareContext";
import type { PublicScheduleShareData } from "../services/IPublicScheduleShareService";

export function PublicMeetingContainer() {
  const { status, data, error, refresh } = usePublicScheduleShareContext();

  return <PublicMeetingView status={status} data={data} error={error} onRetry={refresh} />;
}

export function PublicMeetingView({
  status,
  data,
  error,
  onRetry,
}: {
  status: "loading" | "ready" | "error";
  data: PublicScheduleShareData | null;
  error: string | null;
  onRetry: () => Promise<void>;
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

              <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-card p-6 text-center shadow-sm">
                <p aria-live="polite" className="text-sm text-muted-foreground">{countdown}</p>
                <Button
                  type="button"
                  className="w-full rounded-2xl"
                  disabled={!data.joinAllowed || !data.meetingLink}
                  asChild={data.joinAllowed && !!data.meetingLink}
                >
                  {data.joinAllowed && data.meetingLink ? (
                    <a href={data.meetingLink} target="_blank" rel="noreferrer">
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
                >
                  <CalendarDays size={16} />
                  Ver evento no Google Calendar
                </a>
              ) : (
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

function formatCountdown(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours && `${hours}h`, minutes && `${minutes}min`, `${seconds}seg`]
    .filter(Boolean)
    .join(" ");
}
