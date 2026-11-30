import { beforeEach, describe, expect, it, mock } from "bun:test"

const findUnique = mock(async (_args: unknown) => null as { signingSecret?: string | null } | null)
const updateMany = mock(async (_args: unknown) => ({ count: 1 }))
const upsert = mock(async (_args: unknown) => undefined)
mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: { bethaniaSenderConfig: { findUnique, updateMany, upsert } },
}))

const { PrismaBackofficeBethaniaRepository } = await import("./PrismaBackofficeBethaniaRepository")

beforeEach(() => {
  findUnique.mockReset()
  updateMany.mockReset()
  upsert.mockReset()
})

describe("PrismaBackofficeBethaniaRepository sender secret", () => {
  it("stores the HMAC secret encrypted and decrypts it only for internal use", async () => {
    const repository = new PrismaBackofficeBethaniaRepository()
    const signingSecret = "ab".repeat(32)

    await repository.upsertSenderSecret({ signingSecret, actorProfileId: "actor-1" })

    const write = upsert.mock.calls[0]?.[0] as any
    const ciphertext = write?.create?.signingSecret as string
    expect(ciphertext).toMatch(/^v1\./)
    expect(ciphertext).not.toContain(signingSecret)

    findUnique.mockResolvedValueOnce({ signingSecret: ciphertext })
    await expect(repository.getSenderSecret()).resolves.toBe(signingSecret)
  })

  it("encrypts a pre-encryption secret on first read", async () => {
    const repository = new PrismaBackofficeBethaniaRepository()
    findUnique.mockResolvedValueOnce({ signingSecret: "legacy-plain-secret" })

    await expect(repository.getSenderSecret()).resolves.toBe("legacy-plain-secret")
    const migration = updateMany.mock.calls[0]?.[0] as any
    expect(migration?.where).toEqual({ id: "singleton", signingSecret: "legacy-plain-secret" })
    expect(migration?.data?.signingSecret).toMatch(/^v1\./)
    expect(migration?.data?.signingSecret).not.toContain("legacy-plain-secret")
  })
})
