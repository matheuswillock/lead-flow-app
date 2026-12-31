import { beforeEach, describe, expect, it, mock } from "bun:test"
import { prismaModuleMock, registerPrismaModuleMock } from "@/test/support/prisma-module-mock"

const assignmentFindFirstMock = mock(async () => ({ accessExpiresAt: new Date("2026-12-01T00:00:00.000Z") }))
const assignmentUpdateManyMock = mock(async () => ({ count: 1 }))
const profileFindUniqueMock = mock(async () => ({
  subscriptionStatus: "active",
  subscriptionNextDueDate: new Date("2027-12-04T03:00:00.000Z"),
  hasUnlimitedUsers: false,
  hasPermanentSubscription: false,
}))
const updateMock = mock(async () => ({}))
const subscriptionFindUniqueMock = mock(async () => ({
  subscriptionStatus: "active",
  subscriptionNextDueDate: new Date("2027-12-04T03:00:00.000Z"),
}))
const unusedMock = mock(async () => null)
const changeLogCreateMock = mock(async () => ({}))

registerPrismaModuleMock()
Object.assign(prismaModuleMock, {
  $transaction: async (callback: (transaction: unknown) => Promise<unknown>) =>
    callback({
      profileUserTypeAssignment: {
        findFirst: assignmentFindFirstMock,
        updateMany: assignmentUpdateManyMock,
      },
      profile: { findUnique: profileFindUniqueMock, update: updateMock },
      profileSubscription: {
        findUnique: subscriptionFindUniqueMock,
        findFirst: unusedMock,
        update: updateMock,
      },
      backofficeAdhesion: { findFirst: unusedMock },
      subscriptionChangeLog: { create: changeLogCreateMock },
    }),
})

const { MemberProBillingRepository } = await import("./MemberProBillingRepository")

describe("MemberProBillingRepository.expireMemberProAssignment", () => {
  beforeEach(() => {
    assignmentFindFirstMock.mockClear()
    assignmentUpdateManyMock.mockClear()
    profileFindUniqueMock.mockClear()
    subscriptionFindUniqueMock.mockClear()
    updateMock.mockClear()
    changeLogCreateMock.mockClear()
  })

  it("does not expire a Member PRO assignment into past_due after a paid renewal", async () => {
    const result = await new MemberProBillingRepository().expireMemberProAssignment(
      "profile-youpop",
      new Date("2026-12-12T06:00:00.000Z"),
    )

    expect(result).toBe("skipped")
    expect(assignmentUpdateManyMock).not.toHaveBeenCalled()
    expect(updateMock).not.toHaveBeenCalled()
    expect(changeLogCreateMock).not.toHaveBeenCalled()
  })
})
