import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/[supabaseId]/discador Fase 3 (SGS Operacional)", () => {
  test.setTimeout(180_000)

  test("renderiza abas de ao-vivo e operacao com layout responsivo e sem erros de renderização", async ({
    page,
  }) => {
    await injectE2eAuthCookie(page, {
      id: E2E_MASTER_SUPABASE_ID,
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
