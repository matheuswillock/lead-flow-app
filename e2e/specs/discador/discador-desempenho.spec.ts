import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/[supabaseId]/discador Fase 4 (Desempenho e Operação)", () => {
  test.setTimeout(180_000)

  test("renderiza abas de desempenho e abas estendidas de operação com responsividade", async ({
    page,
  }) => {
    await injectE2eAuthCookie(page, {
      id: E2E_MASTER_SUPABASE_ID,
      email: "master@corretorstudio.test",
    })

    for (const tab of ["ranking", "executivo", "reunioes", "monitoria"]) {
      await page.goto(`/${E2E_MASTER_SUPABASE_ID}/discador/desempenho?tab=${tab}`)
      await page.waitForLoadState("networkidle")
      await expect(page.locator("body")).toContainText(/Desempenho da discadora/i)
      await runResponsiveChecks(page, { label: `discador-desempenho-${tab}` })
    }

    for (const tab of ["listas", "qualificacoes", "agentes", "login"]) {
      await page.goto(`/${E2E_MASTER_SUPABASE_ID}/discador/operacao?tab=${tab}`)
      await page.waitForLoadState("networkidle")
      await expect(page.locator("body")).toContainText(/Operação da discadora/i)
      await runResponsiveChecks(page, { label: `discador-operacao-${tab}` })
    }
  })
})
