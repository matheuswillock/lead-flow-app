import { describe, expect, it } from "bun:test";
import { buildGoogleCalendarEventUrl, resolveGoogleCalendarEventUrl } from "./calendar-event-url";

describe("buildGoogleCalendarEventUrl", () => {
  it("monta o link com eid em base64 de eventId e calendarId real", () => {
    expect(buildGoogleCalendarEventUrl("event-123", "team-calendar@example.com")).toBe(
      "https://calendar.google.com/calendar/event?eid=ZXZlbnQtMTIzIHRlYW0tY2FsZW5kYXJAZXhhbXBsZS5jb20%3D"
    );
  });

  it("rejeita valores ausentes ou calendarId 'primary' que causa 500 no Google Calendar", () => {
    expect(buildGoogleCalendarEventUrl(null, "team-calendar@example.com")).toBeNull();
    expect(buildGoogleCalendarEventUrl("event-123", null)).toBeNull();
    expect(buildGoogleCalendarEventUrl("event-123", "primary")).toBeNull();
    expect(buildGoogleCalendarEventUrl("event-123", "PRIMARY")).toBeNull();
  });
});

describe("resolveGoogleCalendarEventUrl", () => {
  it("prioriza htmlLink salvo pelo Google Calendar quando válido", () => {
    expect(
      resolveGoogleCalendarEventUrl({
        htmlLink: "https://www.google.com/calendar/event?eid=abc123",
        eventId: "event-123",
        calendarId: "primary",
        organizerEmail: "alice@example.com",
      })
    ).toBe("https://www.google.com/calendar/event?eid=abc123");
  });

  it("usa organizerEmail como fallback quando calendarId for 'primary' e não houver htmlLink", () => {
    expect(
      resolveGoogleCalendarEventUrl({
        htmlLink: null,
        eventId: "event-123",
        calendarId: "primary",
        organizerEmail: "alice@example.com",
      })
    ).toBe("https://calendar.google.com/calendar/event?eid=ZXZlbnQtMTIzIGFsaWNlQGV4YW1wbGUuY29t");
  });

  it("retorna null quando calendarId é 'primary' e não há htmlLink nem organizerEmail", () => {
    expect(
      resolveGoogleCalendarEventUrl({
        htmlLink: null,
        eventId: "event-123",
        calendarId: "primary",
        organizerEmail: null,
      })
    ).toBeNull();
  });
});
