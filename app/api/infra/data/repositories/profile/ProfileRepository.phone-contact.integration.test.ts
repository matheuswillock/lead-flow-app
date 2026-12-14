import { afterAll, describe, expect, it } from "bun:test"
import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { prisma } from "@/app/api/infra/data/prisma"
import { profileRepository } from "./ProfileRepository"

const RUN_INTEGRATION =
  process.env.PROFILE_PHONE_CONTACT_INTEGRATION_TEST === "1" && Boolean(process.env.DATABASE_URL)

describe.skipIf(!RUN_INTEGRATION)("phone contact persistence against Postgres", () => {
  const createdProfileIds: string[] = []

  afterAll(async () => {
    await prisma.profile.deleteMany({ where: { id: { in: createdProfileIds } } })
    await prisma.$disconnect()
  })

  it("backfills a legacy Brazilian profile and writes phone metadata for a new operator", async () => {
    const legacy = await prisma.profile.create({
      data: {
        email: `phone-contact.legacy.${randomUUID()}@example.test`,
        phone: "(11) 98765-4321",
      },
      select: { id: true },
    })
    createdProfileIds.push(legacy.id)

    const migration = readFileSync(
      join(process.cwd(), "supabase/migrations/20261213183154_add_phone_contact_fields.sql"),
      "utf8",
    )
    const backfillStart = migration.indexOf('WITH normalized AS (\n  SELECT id, regexp_replace(phone')
    const backfillEndMarker = "WHERE target.id = normalized.id;"
    const backfillEnd = migration.indexOf(backfillEndMarker, backfillStart) + backfillEndMarker.length
    expect(backfillStart).toBeGreaterThanOrEqual(0)
    expect(backfillEnd).toBeGreaterThan(backfillStart)
    await prisma.$executeRawUnsafe(migration.slice(backfillStart, backfillEnd))

    expect(
      await prisma.profile.findUnique({
        where: { id: legacy.id },
        select: { phone: true, phoneCountry: true, phoneE164: true },
      }),
    ).toMatchObject({
      phone: "(11) 98765-4321",
      phoneCountry: "BR",
      phoneE164: "+5511987654321",
    })

    const manager = await prisma.profile.create({
      data: {
        email: `phone-contact.manager.${randomUUID()}@example.test`,
        role: "manager",
      },
      select: { id: true },
    })
    createdProfileIds.push(manager.id)

    const operator = await profileRepository.createOperatorProfileFromPendingOperator({
      supabaseId: randomUUID(),
      fullName: "Phone contact integration",
      email: `phone-contact.operator.${randomUUID()}@example.test`,
      phone: "(21) 98765-4321",
      role: "operator",
      functions: ["SDR"],
      managerId: manager.id,
    })
    createdProfileIds.push(operator.id)

    expect(operator).toMatchObject({
      phone: "(21) 98765-4321",
      phoneCountry: "BR",
      phoneE164: "+5521987654321",
    })
  })
})
