import { expect, test } from "@playwright/test"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("app/backoffice/(app)/propostas", () => {
  test("redireciona usuário não autenticado para o login do backoffice", async ({ page }) => {
    await page.goto("/backoffice/propostas")
    await expect(page).toHaveURL(/\/backoffice\/sign-in/)
  })

  test("passa nas verificações responsivas", async ({ page }) => {
    await page.goto("/backoffice/propostas")
    await runResponsiveChecks(page, "/backoffice/propostas")
  })
})
