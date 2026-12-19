import { beforeEach, describe, expect, it, mock } from "bun:test";

const update = mock(async () => ({ id: "rsvp-1" }));
const findUnique = mock(async () => ({ id: "rsvp-1" }));
const createMany = mock(async () => ({ count: 0 }));

mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: {
    publicScheduleRsvpLink: { createMany, findUnique, update },
  },
}));

const { ScheduleShareRepository } = await import("./ScheduleShareRepository");

describe("ScheduleShareRepository.createOrReplaceRsvpLink", () => {
  beforeEach(() => {
    update.mockClear();
    findUnique.mockClear();
    createMany.mockClear();
  });

  it("rotates a still-active link and refreshes its expiry for email redelivery", async () => {
    const expiresAt = new Date("2027-02-10T12:00:00.000Z");
    const repository = new ScheduleShareRepository();

    const replaced = await repository.createOrReplaceRsvpLink({
      scheduleId: "schedule-1",
      attendeeEmail: "guest@example.com",
      attendeeName: "Guest",
      tokenHash: "new-token-hash",
      expiresAt,
    });

    expect(replaced).toBe(true);
    expect(update).toHaveBeenCalledWith({
      where: { id: "rsvp-1" },
      data: {
        attendeeName: "Guest",
        tokenHash: "new-token-hash",
        expiresAt,
      },
    });
  });
});
