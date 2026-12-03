import { expect, test } from "@playwright/test"
import { runResponsiveChecks } from "../../../../support/responsive"

test.describe("Consentimento OAuth 2.1 do Corretor Studio MCP", () => {
  test("exibe erro claro quando parâmetros OAuth obrigatórios estão ausentes", async ({ page }) => {
    await page.goto("/oauth/mcp/consent")
    await expect(page.getByRole("alert").filter({ hasText: "Parâmetros OAuth inválidos" })).toBeVisible()
    await runResponsiveChecks(page)
  })
})
