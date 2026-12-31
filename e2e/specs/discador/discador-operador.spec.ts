import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db"
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/[supabaseId]/discador Fase 2", () => {
  test.setTimeout(180_000)

  const suffix = randomUUID().slice(0, 8)
  const operatorSupabaseId = randomUUID()
  const operatorEmail = `e2e.dialer.op.${suffix}@corretorstudio.test`
  let operatorProfileId: string | null = null
  let masterTeamId: string | null = null
  let grantId: string | null = null

  test.beforeAll(async () => {
    const prisma = getPrisma()
    const master = await findE2eMasterProfile()
    expect(master).not.toBeNull()
    masterTeamId = master!.activeTeamId

    if (!masterTeamId) {
      const team = await prisma.team.findFirst({
        where: { masterId: master!.id },
        select: { id: true },
      })
      masterTeamId = team?.id ?? null
    }
    expect(masterTeamId).not.toBeNull()

    const feature = await prisma.backofficeFeature.findUnique({
      where: { slug: "discador" },
      select: { id: true },
    })
    if (feature) {
      const grant = await prisma.backofficeFeatureGrant.upsert({
        where: {
          featureId_profileId_grantType: {
            featureId: feature.id,
            profileId: master!.id,
            grantType: "BETA",
          },
        },
        create: {
          featureId: feature.id,
          profileId: master!.id,
          grantType: "BETA",
          isActive: true,
        },
        update: { isActive: true },
        select: { id: true },
      })
      grantId = grant.id
    }

    const op = await prisma.profile.create({
      data: {
        supabaseId: operatorSupabaseId,
        email: operatorEmail,
        fullName: `Operador Discador ${suffix}`,
        role: "operator",
        isMaster: false,
        managerId: master!.id,
        activeTeamId: masterTeamId,
        hasPermanentSubscription: true,
        subscriptionStatus: "active",
      },
      select: { id: true },
    })
    operatorProfileId = op.id

    await prisma.teamMember.create({
      data: {
        teamId: masterTeamId!,
        profileId: operatorProfileId,
        role: "operator",
      },
    })
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    if (operatorProfileId) {
      await prisma.teamMember.deleteMany({ where: { profileId: operatorProfileId } })
      await prisma.profile.delete({ where: { id: operatorProfileId } }).catch(() => null)
    }
    if (grantId) {
      await prisma.backofficeFeatureGrant.delete({ where: { id: grantId } }).catch(() => null)
    }
    await disconnectPrisma()
  })

  test("operador carrega tela da discadora sem senha e rotas de gestão respondem com abas", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context, {
      supabaseId: operatorSupabaseId,
      email: operatorEmail,
    })

    await page.goto(`/${operatorSupabaseId}/discador/operador`)
    await page.waitForLoadState("networkidle")
    await expect(page.locator("body")).toContainText(/Discadora/i)
    await runResponsiveChecks(page, { label: "discador-operador" })

    await injectE2eAuthCookie(context, {
      supabaseId: E2E_MASTER_SUPABASE_ID,
      email: "master@corretorstudio.test",
    })

    for (const subRoute of ["ao-vivo", "desempenho", "operacao"]) {
      await page.goto(`/${E2E_MASTER_SUPABASE_ID}/discador/${subRoute}`)
      await page.waitForLoadState("networkidle")
      await runResponsiveChecks(page, { label: `discador-${subRoute}` })
    }
  })
})
