import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, getPrisma } from "../../support/db"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/backoffice/(app)/discador", () => {
  test.setTimeout(120_000)

  let backofficeProfileId: string | null = null
  let backofficeSupabaseId = ""
  let backofficeEmail = ""

  test.beforeAll(async () => {
    const prisma = getPrisma()
    backofficeSupabaseId = randomUUID()
    backofficeEmail = `e2e.backoffice.discador.${Date.now()}@example.com`
    const profile = await prisma.profile.create({
      data: {
        supabaseId: backofficeSupabaseId,
        email: backofficeEmail,
        fullName: "E2E Backoffice Discador",
        role: "backoffice",
        isMaster: false,
      },
      select: { id: true },
    })
    backofficeProfileId = profile.id

    await prisma.backofficeUser.create({
      data: { profileId: profile.id, email: backofficeEmail, fullAccess: true, isActive: true },
    })
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    if (backofficeProfileId) {
      await prisma.backofficeUser.deleteMany({ where: { profileId: backofficeProfileId } }).catch(() => null)
      await prisma.profile.deleteMany({ where: { id: backofficeProfileId } }).catch(() => null)
    }
    await disconnectPrisma()
  })

  test("renderiza painel backoffice da discadora com layout responsivo", async ({ context, page }) => {
    await injectE2eAuthCookie(context, {
      supabaseId: backofficeSupabaseId,
      email: backofficeEmail,
    })

    await page.goto("/backoffice/discador")
    await expect(page.getByRole("heading", { name: /Discadora/i })).toBeVisible({ timeout: 60_000 })
    await page.waitForLoadState("networkidle")
    await runResponsiveChecks(page, { label: "backoffice-discador" })
  })
})
