import { test, expect } from "@playwright/test"
import { runResponsiveChecks } from "../../../support/responsive"

test.describe("Backoffice - Usuários Isentos", () => {
  test("rota /backoffice/features/isentos responde sem erro 500 e mantém layout responsivo", async ({ page }) => {
    const response = await page.goto("/backoffice/features/isentos")
    expect(response?.status()).toBeLessThan(500)
    await runResponsiveChecks(page)
  })
})
