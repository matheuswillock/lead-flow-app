import { describe, expect, it } from "bun:test";
import { buildGoogleCalendarEventUrl } from "./calendar-event-url";

describe("buildGoogleCalendarEventUrl", () => {
  it("creates a link to the existing Google Calendar event", () => {
    expect(buildGoogleCalendarEventUrl("event-123", "team-calendar@example.com")).toBe(
      "https://calendar.google.com/calendar/event?eid=ZXZlbnQtMTIzIHRlYW0tY2FsZW5kYXJAZXhhbXBsZS5jb20%3D"
    );
  });

  it("returns null when either event identifier is missing", () => {
    expect(buildGoogleCalendarEventUrl(null, "primary")).toBeNull();
    expect(buildGoogleCalendarEventUrl("event-123", null)).toBeNull();
  });
});
