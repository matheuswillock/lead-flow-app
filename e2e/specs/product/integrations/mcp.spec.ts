import { expect, test } from "@playwright/test"
import { runResponsiveChecks } from "../../../support/responsive"

test.describe("Integrações — Corretor Studio MCP", () => {
  test("rota de Integrações MCP exige sessão autenticada", async ({ page }) => {
    await page.goto("/00000000-0000-0000-0000-000000000001/integrations/mcp")
    await expect(page).toHaveURL(/sign-in/)
    await runResponsiveChecks(page)
  })
})
