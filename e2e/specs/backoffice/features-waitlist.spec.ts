import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/backoffice/(app)/features/lista-de-espera", () => {
  test.setTimeout(180_000)

  const suffix = randomUUID().slice(0, 8)
  let backofficeProfileId: string | null = null
  let backofficeSupabaseId = ""
  let backofficeEmail = ""
  let seedEntryId: string | null = null

  test.beforeAll(async () => {
    const prisma = getPrisma()
    backofficeSupabaseId = randomUUID()
    backofficeEmail = `e2e.backoffice.waitlist.${suffix}@corretorstudio.test`

    const profile = await prisma.profile.create({
      data: {
        supabaseId: backofficeSupabaseId,
        email: backofficeEmail,
        fullName: "E2E Backoffice Waitlist",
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

    const masterProfile = await findE2eMasterProfile()
    const dialer = await prisma.backofficeFeature.findUnique({
      where: { slug: "discador" },
      select: { id: true },
    })

    if (masterProfile && dialer) {
      const entry = await prisma.backofficeFeatureWaitlistEntry.upsert({
        where: {
          featureId_profileId: {
            featureId: dialer.id,
            profileId: masterProfile.id,
          },
        },
        update: {
          contactPhone: "(11) 97777-0000",
          notes: "Entrada E2E para verificação no backoffice",
        },
        create: {
          featureId: dialer.id,
          profileId: masterProfile.id,
          teamId: masterProfile.activeTeamId,
          requesterRole: "master",
          contactPhone: "(11) 97777-0000",
          notes: "Entrada E2E para verificação no backoffice",
        },
        select: { id: true },
      })
      seedEntryId = entry.id
    }
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    if (seedEntryId) {
      await prisma.backofficeFeatureWaitlistEntry
        .deleteMany({ where: { id: seedEntryId } })
        .catch(() => null)
    }
    if (backofficeProfileId) {
      await prisma.backofficeUser
        .deleteMany({ where: { profileId: backofficeProfileId } })
        .catch(() => null)
      await prisma.profile.deleteMany({ where: { id: backofficeProfileId } }).catch(() => null)
    }
    await disconnectPrisma()
  })

  test.beforeEach(async ({ context }) => {
    await injectE2eAuthCookie(context, {
      supabaseId: backofficeSupabaseId,
      email: backofficeEmail,
    })
  })

  test("lista inscritos por feature, exibe toggle em Funcionalidades, opção no Notificador e valida responsividade", async ({
    page,
  }) => {
    await page.goto("/backoffice/features/lista-de-espera")
    await expect(
      page.getByRole("heading", { name: "Lista de espera por funcionalidade" })
    ).toBeVisible({ timeout: 60_000 })

    await expect(page.getByText("Inscritos — Discador")).toBeVisible({ timeout: 30_000 })
    await expect(
      page.getByText("Entrada E2E para verificação no backoffice").first()
    ).toBeVisible()

    await runResponsiveChecks(page)

    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto("/backoffice/features")
    await page.getByRole("button", { name: "Nova funcionalidade" }).click()
    const waitlistSwitch = page.getByRole("switch", { name: "Habilitar lista de espera" })
    const comingSoonSwitch = page.getByRole("switch", { name: "Exibir tag Em breve no menu" })
    await expect(waitlistSwitch).toBeVisible()
    await expect(comingSoonSwitch).toBeDisabled()
    await waitlistSwitch.click()
    await expect(comingSoonSwitch).toBeEnabled()
    await comingSoonSwitch.click()
    await expect(comingSoonSwitch).toBeChecked()

    await page.goto("/backoffice/notificacoes-vendas")
    await expect(page.getByRole("tab", { name: /Lista de espera/i }).or(page.getByText("Lista de espera").first())).toBeVisible({
      timeout: 30_000,
    })
  })
})
