import { randomUUID } from "node:crypto"
import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test"
import type { NextRequest } from "next/server"
import { prisma } from "@/app/api/infra/data/prisma"
import { hardDeleteBackofficeLeadsByIds } from "@/e2e/support/lead-hard-delete"

/**
 * Aba Faturas do backoffice contra o banco do stack: cobranças do provedor atual vivem em
 * `backoffice_adhesion_payments` e `billing_grace_payments`, e não dependem de cadastro do cliente
 * em nenhum provedor externo. Liga com `BACKOFFICE_CLIENT_INVOICES_INTEGRATION_TEST=1`.
 */
const RUN_INTEGRATION =
  process.env.BACKOFFICE_CLIENT_INVOICES_INTEGRATION_TEST === "1" && Boolean(process.env.DATABASE_URL)

mock.module("server-only", () => ({}))
mock.module("next/server", () => ({ NextResponse: Response, connection: async () => {} }))
mock.module("@/app/api/v1/backoffice/utils/getBackofficeAccess", () => ({
  getBackofficeAccess: async () => ({
    access: { profileId: "op-1", backofficeUserId: null, backofficeEmail: "op@example.com", fullAccess: true },
  }),
}))

type InvoiceItem = { id: string; status: string; statusGroup: string; value: number }

describe.skipIf(!RUN_INTEGRATION)("GET /backoffice/platform-users/[id]/invoices", () => {
  const token = randomUUID().slice(0, 8)
  let masterId = ""
  let leadId = ""

  beforeAll(async () => {
    const master = await prisma.profile.create({
      data: {
        email: `faturas.${token}@example.com`,
        fullName: "Cliente sem cadastro em provedor externo",
        role: "manager",
        isMaster: true,
      },
      select: { id: true },
    })
    masterId = master.id
    const lead = await prisma.backofficeLead.create({
      data: { name: `Lead ${token}`, email: `faturas.${token}@example.com` },
      select: { id: true },
    })
    leadId = lead.id
    await prisma.backofficeAdhesion.create({
      data: {
        leadId,
        fullName: "Cliente",
        phone: "11999999999",
        cycle: "monthly",
        monthlyBaseAmount: 100,
        monthlyExtraTeamsAmount: 0,
        monthlyExtraUsersAmount: 0,
        monthlyTotalAmount: 100,
        totalAmount: 100,
        tokenHash: `hash-${token}`,
        tokenPreview: token,
        expiresAt: new Date(Date.now() + 86_400_000),
        status: "paid",
        paidAt: new Date(),
        createdProfileId: masterId,
        providerPayments: {
          create: {
            amountCents: 10_000,
            status: "completed",
            provider: "OUTRO_PSP",
            providerEnvironment: "DEV",
            idempotencyKey: `idem-${token}`,
            payerName: "Cliente",
            payerEmail: `faturas.${token}@example.com`,
            payerTaxId: "00000000000",
            payerCellphone: "11999999999",
            confirmedAt: new Date(),
            completedAt: new Date(),
          },
        },
      },
    })
    await prisma.billingGracePayment.create({
      data: {
        accountId: masterId,
        cycle: "monthly",
        amountCents: 15_000,
        effectivePriceCents: 15_000,
        status: "completed",
        provider: "OUTRO_PSP",
        providerEnvironment: "DEV",
        idempotencyKey: `renew-${token}`,
        confirmedAt: new Date(),
        completedAt: new Date(),
      },
    })
  })

  afterAll(async () => {
    await prisma.billingGracePayment.deleteMany({ where: { accountId: masterId } })
    await prisma.backofficeAdhesion.deleteMany({ where: { leadId } })
    await hardDeleteBackofficeLeadsByIds(prisma, [leadId])
    await prisma.profile.deleteMany({ where: { id: masterId } })
  })

  it("lista a adesão e a renovação pagas pelo provedor atual", async () => {
    const { GET } = await import("./route")
    const request = new Request(`http://localhost/api?page=1&pageSize=10`) as unknown as NextRequest

    const response = await GET(request, { params: Promise.resolve({ id: masterId }) })
    const body = (await response.json()) as {
      isValid: boolean
      result: { items: InvoiceItem[]; summary: { charged: number } }
    }

    expect(body.isValid).toBe(true)
    expect(body.result.items.map((item) => [item.value, item.statusGroup]).sort()).toEqual([
      [100, "paid"],
      [150, "paid"],
    ])
    expect(body.result.summary.charged).toBe(2)
  })
})
