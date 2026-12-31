import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db"
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/[supabaseId]/discador", () => {
  test.setTimeout(180_000)

  const suffix = randomUUID().slice(0, 8)
  const operatorSupabaseId = randomUUID()
  const operatorEmail = `e2e.operator.waitlist.${suffix}@corretorstudio.test`
  let operatorProfileId: string | null = null
  let masterProfileId: string | null = null
  let masterTeamId: string | null = null
  let dialerFeatureId: string | null = null
  let originalComingSoonEnabled = false
  let originalWaitlistEnabled = false
  let originalBetaEnabled = false
  let originalInheritParentSettings = false
  let originalIsActive = true

  test.beforeAll(async () => {
    const prisma = getPrisma()
    const masterProfile = await findE2eMasterProfile()
    expect(masterProfile, "Seed E2E ausente — rode `bun run db:seed:e2e`").not.toBeNull()
    masterProfileId = masterProfile!.id
    masterTeamId = masterProfile!.activeTeamId

    if (!masterTeamId) {
      const team = await prisma.team.findFirst({
        where: { masterId: masterProfile!.id },
        select: { id: true },
      })
      masterTeamId = team?.id ?? null
    }
    expect(masterTeamId).not.toBeNull()

    const dialer = await prisma.backofficeFeature.findUnique({
      where: { slug: "discador" },
      select: {
        id: true,
        comingSoonEnabled: true,
        waitlistEnabled: true,
        betaEnabled: true,
        inheritParentSettings: true,
        isActive: true,
      },
    })
    expect(dialer, "Feature discador deve existir no catálogo").not.toBeNull()
    dialerFeatureId = dialer!.id
    originalComingSoonEnabled = dialer!.comingSoonEnabled
    originalWaitlistEnabled = dialer!.waitlistEnabled
    originalBetaEnabled = dialer!.betaEnabled
    originalInheritParentSettings = dialer!.inheritParentSettings
    originalIsActive = dialer!.isActive
    await prisma.backofficeFeature.update({
      where: { id: dialerFeatureId },
      data: {
        isActive: true,
        inheritParentSettings: false,
        waitlistEnabled: true,
        betaEnabled: false,
        comingSoonEnabled: true,
      },
    })

    const opProfile = await prisma.profile.create({
      data: {
        supabaseId: operatorSupabaseId,
        email: operatorEmail,
        fullName: `Operador E2E ${suffix}`,
        role: "operator",
        isMaster: false,
        managerId: masterProfile!.id,
        activeTeamId: masterTeamId,
        hasPermanentSubscription: true,
        subscriptionStatus: "active",
      },
      select: { id: true },
    })
    operatorProfileId = opProfile.id

    await prisma.teamMember.create({
      data: {
        teamId: masterTeamId!,
        profileId: opProfile.id,
        role: "operator",
        functions: ["SDR"],
      },
    })
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    if (masterProfileId && dialerFeatureId) {
      await prisma.backofficeFeatureWaitlistEntry
        .deleteMany({
          where: { profileId: masterProfileId, featureId: dialerFeatureId },
        })
        .catch(() => null)
    }
    if (dialerFeatureId) {
      await prisma.backofficeFeature
        .update({
          where: { id: dialerFeatureId },
          data: {
            isActive: originalIsActive,
            inheritParentSettings: originalInheritParentSettings,
            comingSoonEnabled: originalComingSoonEnabled,
            waitlistEnabled: originalWaitlistEnabled,
            betaEnabled: originalBetaEnabled,
          },
        })
        .catch(() => null)
    }
    if (operatorProfileId) {
      await prisma.teamMember
        .deleteMany({ where: { profileId: operatorProfileId } })
        .catch(() => null)
      await prisma.profile.deleteMany({ where: { id: operatorProfileId } }).catch(() => null)
    }
    await disconnectPrisma()
  })

  test("exibe novo sidebar por domínios, colapsa mantendo ícones e permite Master entrar na lista de espera do Discador", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context)
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
      },
      { supabaseId: E2E_MASTER_SUPABASE_ID, version: WHATS_NEW_VERSION }
    )

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/crm`)

    const sidebar = page.locator('[data-slot="sidebar"]')
    await expect(sidebar).toBeVisible({ timeout: 60_000 })
    await expect(sidebar.getByText("Comercial", { exact: true })).toBeVisible()
    await expect(sidebar.getByText("Gestão", { exact: true })).toBeVisible()
    await expect(sidebar.getByText("Atividade do Time")).toHaveCount(0)
    await expect(sidebar.getByRole("link", { name: "Automações" })).toHaveCount(0)
    await expect(
      sidebar.getByRole("button", { name: "Buscar opção no menu lateral" })
    ).toBeVisible()

    const dialerLink = sidebar.getByRole("link", { name: "Discador" })
    await expect(dialerLink).toBeVisible({ timeout: 20_000 })
    const featureAccessResponse = await page.request.get("/api/v1/features/access")
    expect(featureAccessResponse.ok()).toBe(true)
    const featureAccess = await featureAccessResponse.json()
    expect(featureAccess.result.comingSoonSlugs).toContain("discador")
    await expect(sidebar.getByText("Em breve").first()).toBeVisible()

    // Colapsa para o modo somente ícones e expande de volta
    const collapseTrigger = page.locator('[data-sidebar="trigger"]').first()
    await collapseTrigger.click()
    await expect(page.locator('[data-state="collapsed"]')).toBeVisible()
    await expect(sidebar.locator('a[href$="/crm"] svg')).toBeVisible()
    await collapseTrigger.click()
    await expect(page.locator('[data-state="expanded"]')).toBeVisible()

    // Navega para a página de lista de espera do Discador e envia inscrição
    await dialerLink.click()
    await expect(page).toHaveURL(new RegExp(`/${E2E_MASTER_SUPABASE_ID}/discador`))
    await expect(page.getByRole("heading", { name: "Discador", level: 1 })).toBeVisible({
      timeout: 30_000,
    })

    await page.getByLabel("WhatsApp / Telefone de contato (opcional)").fill("(11) 98888-7777")
    await page
      .getByLabel(/Como sua operação pretende usar/i)
      .fill("Equipe comercial com 8 corretores em operação ativa.")
    await page.getByRole("button", { name: "Entrar na lista de espera" }).click()

    await expect(page.getByText("Você já está na lista de espera")).toBeVisible({
      timeout: 20_000,
    })

    await runResponsiveChecks(page)
  })

  test("permite Operator abrir a página informativa sem entrar na lista de espera", async ({
    context,
    page,
  }) => {
    await getPrisma().backofficeFeature.update({
      where: { id: dialerFeatureId! },
      data: {
        waitlistEnabled: true,
        betaEnabled: false,
        comingSoonEnabled: false,
      },
    })
    await injectE2eAuthCookie(context, {
      supabaseId: operatorSupabaseId,
      email: operatorEmail,
    })
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
      },
      { supabaseId: operatorSupabaseId, version: WHATS_NEW_VERSION }
    )

    await page.goto(`/${operatorSupabaseId}/crm`)
    const sidebar = page.locator('[data-slot="sidebar"]')
    await expect(sidebar).toBeVisible({ timeout: 60_000 })

    const dialerLink = sidebar.getByRole("link", { name: /Discador/i })
    await expect(dialerLink).toBeVisible()
    await expect(dialerLink).toBeEnabled()

    await expect(sidebar.getByText("Em breve")).toHaveCount(0)
    await dialerLink.click()
    await expect(page.locator("h1:visible", { hasText: "Acesso será liberado em breve" })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole("button", { name: "Entrar na lista de espera" })).toHaveCount(0)
  })
})
