import { expect, test } from "@playwright/test"
import { runResponsiveChecks } from "../../../support/responsive"

test.describe("app/proposta/expirada", () => {
  test("exibe aviso de proposta vencida com CTA de WhatsApp", async ({ page }) => {
    const response = await page.goto("/proposta/expirada")
    expect(response?.status()).toBe(200)

    await expect(page.getByRole("heading", { level: 1 })).toContainText("venceu")
    const cta = page.getByRole("link", { name: /Conversar no WhatsApp/i })
    await expect(cta).toBeVisible()
    await expect(cta).toHaveAttribute("href", /^https:\/\/wa\.me\//)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/)
  })

  test("passa nas verificações responsivas", async ({ page }) => {
    await page.goto("/proposta/expirada")
    await runResponsiveChecks(page, "/proposta/expirada")
  })
})
