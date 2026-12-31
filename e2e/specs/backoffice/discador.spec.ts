import { expect, test } from "@playwright/test"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/backoffice/(app)/discador", () => {
  test.setTimeout(120_000)

  test("renderiza painel backoffice da discadora com layout responsivo", async ({ page }) => {
    await page.goto("/backoffice/discador")
    await page.waitForLoadState("networkidle")
    await expect(page.locator("body")).toBeVisible()
    await runResponsiveChecks(page, { label: "backoffice-discador" })
  })
})
