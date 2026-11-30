import { describe, expect, it, mock } from "bun:test"

const updateMany = mock(async (_args: unknown) => ({ count: 1 }))
let profilePhone: string | null = "(11) 98765-4321"
const findUnique = mock(async () => ({ id: "profile-1", phone: profilePhone }))
const findChallenges = mock(async () => [])
const createChallenge = mock(async (args: any) => ({ ...args.data, profileId: "profile-1" }))
const updateProfile = mock(async (_args: unknown) => ({ count: 1 }))
const tx = {
  profile: { findUnique, updateMany: updateProfile },
  bethaniaVerificationChallenge: { updateMany, findMany: findChallenges, create: createChallenge },
  $queryRaw: async () => [{ id: "profile-1" }],
}

mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: {
    ...tx,
    $transaction: async (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
  },
}))

const { PrismaWhatsAppVerificationRepository } = await import("./PrismaWhatsAppVerificationRepository")

describe("PrismaWhatsAppVerificationRepository.incrementFailedAttempt", () => {
  it("increments attempts atomically up to maxAttempts without matching stale expectedAttempts", async () => {
    updateMany.mockClear()
    const repository = new PrismaWhatsAppVerificationRepository()
    const now = new Date("2026-11-28T12:00:00.000Z")

    await Promise.all([
      repository.incrementFailedAttempt({ supabaseId: "sub-1", id: "challenge-1", maxAttempts: 5, now }),
      repository.incrementFailedAttempt({ supabaseId: "sub-1", id: "challenge-1", maxAttempts: 5, now }),
    ])

    expect(updateMany).toHaveBeenCalledTimes(2)
    for (const [call] of updateMany.mock.calls) {
      expect(call).toEqual({
        where: {
          id: "challenge-1",
          profileId: "profile-1",
          consumedAt: null,
          attempts: { lt: 5 },
          expiresAt: { gt: now },
        },
        data: { attempts: { increment: 1 } },
      })
    }
  })

  it("rejects a verification request for a number that differs from profile.phone", async () => {
    profilePhone = "(11) 98765-4321"
    createChallenge.mockClear()
    const repository = new PrismaWhatsAppVerificationRepository()
    const now = new Date("2026-11-28T12:00:00.000Z")

    const result = await repository.issueChallenge({
      supabaseId: "sub-1",
      id: "challenge-1",
      phone: "+5511999999999",
      codeHash: "hash",
      createdAt: now,
      expiresAt: new Date(now.getTime() + 600_000),
    })

    expect(result).toBeNull()
    expect(createChallenge).not.toHaveBeenCalled()
  })
})
