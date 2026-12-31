import { randomUUID } from "node:crypto"
import { mkdirSync } from "node:fs"
import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, getPrisma } from "../../support/db"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/backoffice/(app)/studio-meet", () => {
  test.setTimeout(120_000)

  const suffix = randomUUID().slice(0, 8)
  let backofficeProfileId: string | null = null
  let backofficeSupabaseId = ""
  let backofficeEmail = ""

  test.beforeAll(async () => {
    const prisma = getPrisma()
    backofficeSupabaseId = randomUUID()
    backofficeEmail = `e2e.backoffice.studiomeet.${suffix}@corretorstudio.test`

    const profile = await prisma.profile.create({
      data: {
        supabaseId: backofficeSupabaseId,
        email: backofficeEmail,
        fullName: "E2E Backoffice Studio Meet",
        role: "backoffice",
        isMaster: false,
      },
      select: { id: true, email: true },
    })
    backofficeProfileId = profile.id

    await prisma.backofficeUser.create({
      data: {
        profileId: profile.id,
        email: profile.email,
        fullAccess: true,
        isActive: true,
      },
    })
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    if (backofficeProfileId) {
      await prisma.backofficeUser.deleteMany({ where: { profileId: backofficeProfileId } }).catch(() => {})
      await prisma.profile.deleteMany({ where: { id: backofficeProfileId } }).catch(() => {})
    }
    await disconnectPrisma()
  })

  test("renderiza Backoffice Studio Meet autenticado, valida responsividade e captura prints", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context, {
      supabaseId: backofficeSupabaseId,
      email: backofficeEmail,
    })

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/backoffice/studio-meet")
    await expect(page.getByRole("heading", { name: "Studio Meet" })).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole("heading", { name: "Credenciais LiveKit Cloud" })).toBeVisible({ timeout: 30_000 })

    mkdirSync("test-results/visual-audit", { recursive: true })
    await page.screenshot({ path: "test-results/visual-audit/backoffice-studio-meet-1440.png", fullPage: true })

    await page.getByRole("tab", { name: "Monitoramento e Telemetria" }).click()
    await expect(page.getByText("Salas ativas e agendadas")).toBeVisible()
    await page.getByRole("tab", { name: "Credenciais LiveKit" }).click()

    await page.setViewportSize({ width: 375, height: 812 })
    await page.screenshot({ path: "test-results/visual-audit/backoffice-studio-meet-375.png", fullPage: true })

    await runResponsiveChecks(page)
  })
})
