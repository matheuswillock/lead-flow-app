import { randomUUID } from "node:crypto"
import { mkdirSync } from "node:fs"
import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, getPrisma } from "../../support/db"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/[supabaseId]/studio-meet", () => {
  test.setTimeout(120_000)

  const suffix = randomUUID().slice(0, 8)
  const supabaseId = randomUUID()
  const email = `e2e.studiomeet.${suffix}@corretorstudio.test`
  let profileId: string | null = null
  let teamId: string | null = null

  test.beforeAll(async () => {
    const prisma = getPrisma()
    const crmProduct = await prisma.backofficeProduct.findFirstOrThrow({
      where: { isActive: true, featureSlugs: { has: "crm" } },
      select: { id: true },
    })
    const feature = await prisma.backofficeFeature.findUniqueOrThrow({
      where: { slug: "studio-meet" },
      select: { id: true },
    })

    const profile = await prisma.profile.create({
      data: {
        email,
        supabaseId,
        fullName: "E2E Studio Meet Master",
        role: "manager",
        isMaster: true,
        subscriptionStatus: "active",
        phone: `+55119${suffix.replace(/\D/g, "0").padEnd(8, "1").slice(0, 8)}`,
        whatsappPhoneVerifiedAt: new Date(),
      },
      select: { id: true },
    })
    profileId = profile.id

    const team = await prisma.team.create({
      data: { name: `E2E Studio Meet ${suffix}`, masterId: profile.id },
      select: { id: true },
    })
    teamId = team.id

    await prisma.teamMember.create({
      data: { teamId: team.id, profileId: profile.id, role: "manager" },
    })
    await prisma.profile.update({
      where: { id: profile.id },
      data: { activeTeamId: team.id },
    })
    await prisma.profileSubscription.create({
      data: {
        profileId: profile.id,
        productId: crmProduct.id,
        subscriptionStatus: "active",
        subscriptionNextDueDate: new Date(Date.now() + 30 * 86_400_000),
      },
    })
    await prisma.backofficeFeatureGrant.create({
      data: {
        featureId: feature.id,
        profileId: profile.id,
        grantType: "BETA",
        accessLevel: "FULL",
        betaTeamScope: "ALL_TEAMS",
        isActive: true,
      },
    })
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    if (teamId) {
      await prisma.studioMeetRoom.deleteMany({ where: { teamId } }).catch(() => {})
      await prisma.teamMember.deleteMany({ where: { teamId } }).catch(() => {})
      await prisma.team.deleteMany({ where: { id: teamId } }).catch(() => {})
    }
    if (profileId) {
      await prisma.backofficeFeatureGrant.deleteMany({ where: { profileId } }).catch(() => {})
      await prisma.profileSubscription.deleteMany({ where: { profileId } }).catch(() => {})
      await prisma.profile.deleteMany({ where: { id: profileId } }).catch(() => {})
    }
    await disconnectPrisma()
  })

  test("renderiza workspace Studio Meet autenticado, cria sala e valida responsividade", async ({
    baseURL,
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context, { supabaseId, email })
    await context.addCookies([
      { name: "sidebar_state", value: "true", url: baseURL ?? "http://127.0.0.1:3000" },
    ])
    await context.addInitScript((id: string) => {
      window.localStorage.setItem(`whats-new:seen:v2:${id}`, "true")
    }, supabaseId)

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/${supabaseId}/studio-meet`, { waitUntil: "domcontentloaded" })
    await expect(page.getByRole("heading", { name: "Studio Meet" })).toBeVisible({ timeout: 60_000 })

    await expect(page.getByRole("link", { name: /Studio Meet/i })).toBeVisible({ timeout: 30_000 })

    await page.getByRole("button", { name: "Nova sala" }).click()
    const roomTitle = "Reunião E2E Studio Meet"
    await page.getByLabel("Título da reunião").fill(roomTitle)
    await page.getByRole("button", { name: "Criar sala" }).click()
    await expect(page.getByText(roomTitle).first()).toBeVisible({ timeout: 30_000 })

    mkdirSync("test-results/visual-audit", { recursive: true })
    await page.screenshot({ path: "test-results/visual-audit/workspace-studio-meet-1440.png", fullPage: true })

    await page.setViewportSize({ width: 375, height: 812 })
    await page.screenshot({ path: "test-results/visual-audit/workspace-studio-meet-375.png", fullPage: true })

    await runResponsiveChecks(page)
  })
})
