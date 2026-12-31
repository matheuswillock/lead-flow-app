import { describe, expect, it } from "bun:test";
import { canConfirmMeetingPresence, hasMeetingStarted } from "./lead-meeting";

describe("hasMeetingStarted", () => {
  const meetingDate = new Date("2026-12-24T20:30:00.000Z");

  it("retorna false antes do horário da reunião", () => {
    expect(hasMeetingStarted(meetingDate, new Date("2026-12-24T20:29:59.000Z"))).toBe(false);
  });

  it("retorna true no horário exato e após o início da reunião", () => {
    expect(hasMeetingStarted(meetingDate, new Date("2026-12-24T20:30:00.000Z"))).toBe(true);
    expect(hasMeetingStarted(meetingDate, new Date("2026-12-24T21:00:00.000Z"))).toBe(true);
  });
});

describe("canConfirmMeetingPresence", () => {
  const meetingDate = new Date("2026-12-24T20:30:00.000Z");

  it("bloqueia confirmação antes do horário da reunião", () => {
    expect(
      canConfirmMeetingPresence({
        status: "scheduled",
        meetingDate,
        isTransfer: false,
        now: new Date("2026-12-24T20:00:00.000Z"),
      })
    ).toBe(false);
  });

  it("permite confirmação a partir do horário da reunião", () => {
    expect(
      canConfirmMeetingPresence({
        status: "scheduled",
        meetingDate,
        isTransfer: false,
        now: new Date("2026-12-24T20:30:00.000Z"),
      })
    ).toBe(true);
  });
});
