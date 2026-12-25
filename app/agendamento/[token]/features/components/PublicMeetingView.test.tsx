import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "bun:test";
import { PublicMeetingView } from "./PublicMeetingView";

const meeting = {
  leadName: "Ana Souza",
  meetingTitle: "Conversa inicial",
  meetingDate: "2026-12-19T15:00:00.000Z",
  meetingType: "online",
  expiresAt: "2026-12-20T15:00:00.000Z",
  availableAt: "2026-12-19T14:55:00.000Z",
  timezone: "America/Sao_Paulo",
  joinAllowed: false,
  meetingLink: "https://meet.example.com/room",
  calendarEventUrl: null,
  canRespondToRsvp: false,
  rsvpStatus: null,
  isPreSchedule: false,
};

describe("PublicMeetingView", () => {
  it("does not enable join before backend authorization and renders LP sections", () => {
    const html = renderToStaticMarkup(
      <PublicMeetingView status="ready" data={meeting} error={null} onRetry={async () => {}} />,
    );

    expect(html).toContain("disabled");
    expect(html).toContain("Plano de saúde de empresário");
    expect(html).toContain("Ana Souza");
    expect(html).toContain("Participar da reunião");
    expect(html).toContain("Dois caminhos.");
    expect(html).toContain("Como ");
    expect(html).toContain("O que fazemos ");
    expect(html).toContain("O primeiro passo é ");
    expect(html).toContain("/operadoras/sulamerica.svg");
    expect(html).toContain("Para aceitar ou recusar, use o convite da reunião recebido por e-mail.");
    expect(html).not.toContain("Ver evento no Google Calendar");
  });

  it("shows join and Calendar actions only when backend allows and event URL exists", () => {
    const html = renderToStaticMarkup(
      <PublicMeetingView
        status="ready"
        data={{ ...meeting, joinAllowed: true, calendarEventUrl: "https://calendar.google.com/event" }}
        error={null}
        onRetry={async () => {}}
      />,
    );

    expect(html).toContain('href="https://meet.example.com/room"');
    expect(html).toContain('href="https://calendar.google.com/event"');
    expect(html).toContain("Ver evento no Google Calendar");
  });
});
