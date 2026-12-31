import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db"
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/[supabaseId]/discador Fase 3 (SGS Operacional)", () => {
  test.setTimeout(180_000)

  let grantId: string | null = null

  test.beforeAll(async () => {
    const prisma = getPrisma()
    const master = await findE2eMasterProfile()
    expect(master).not.toBeNull()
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
  })

  test.afterAll(async () => {
    if (grantId) {
      await getPrisma().backofficeFeatureGrant.delete({ where: { id: grantId } }).catch(() => null)
    }
    await disconnectPrisma()
  })

  test("renderiza abas de ao-vivo e operacao com layout responsivo e sem erros de renderização", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context, {
      supabaseId: E2E_MASTER_SUPABASE_ID,
      email: "master@corretorstudio.test",
    })

    for (const tab of ["visao-geral", "ao-vivo", "radar"]) {
      await page.goto(`/${E2E_MASTER_SUPABASE_ID}/discador/ao-vivo?tab=${tab}`)
      await page.waitForLoadState("networkidle")
      await expect(page.locator("body")).toContainText(/Monitoramento ao vivo/i)
      await runResponsiveChecks(page, { label: `discador-ao-vivo-${tab}` })
    }

    for (const tab of ["ligacoes", "campanhas"]) {
      await page.goto(`/${E2E_MASTER_SUPABASE_ID}/discador/operacao?tab=${tab}`)
      await page.waitForLoadState("networkidle")
      await expect(page.locator("body")).toContainText(/Operação da discadora/i)
      await runResponsiveChecks(page, { label: `discador-operacao-${tab}` })
    }
  })
})
