import { afterEach, describe, expect, it } from "bun:test";
import {
  generateOpaqueScheduleShareToken,
  generateScheduleShareToken,
  getPublicMeetingExpiry,
  getPublicMeetingJoinAvailableAt,
  parseScheduleShareToken,
} from "./schedule-share";

const originalEncryptionKey = process.env.ENCRYPTION_KEY;

afterEach(() => {
  if (originalEncryptionKey === undefined) delete process.env.ENCRYPTION_KEY;
  else process.env.ENCRYPTION_KEY = originalEncryptionKey;
});

describe("schedule share tokens and timing", () => {
  it("generates an opaque token that remains stable when the meeting is rescheduled", () => {
    process.env.ENCRYPTION_KEY = "test-encryption-key";

    const token = generateOpaqueScheduleShareToken("schedule-id-not-for-public");

    expect(token).not.toContain("schedule-id-not-for-public");
    expect(generateOpaqueScheduleShareToken("schedule-id-not-for-public")).toBe(token);
  });

  it("expires eight hours after the meeting and allows joining five minutes before it", () => {
    const meetingDate = new Date("2026-12-18T10:00:00Z");

    expect(getPublicMeetingExpiry(meetingDate).toISOString()).toBe("2026-12-18T18:00:00.000Z");
    expect(getPublicMeetingJoinAvailableAt(meetingDate).toISOString()).toBe("2026-12-18T09:55:00.000Z");
  });

  it("continues to parse signed legacy share links", () => {
    process.env.ENCRYPTION_KEY = "test-encryption-key";
    const expiresAt = new Date("2026-12-18T18:00:00Z");
    const token = generateScheduleShareToken("legacy-schedule-id", expiresAt);

    expect(parseScheduleShareToken(token)).toEqual({ scheduleId: "legacy-schedule-id", expiresAt });
  });
});
