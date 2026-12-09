import { expect, test } from "@playwright/test"
import { runResponsiveChecks } from "../../support/responsive"

test.describe("Backoffice — WhatsApp Studio (D-API)", () => {
  test("redireciona usuário não autenticado para sign-in ao acessar /backoffice/whatsapp", async ({
    page,
  }) => {
    await page.goto("/backoffice/whatsapp")
    await expect(page).toHaveURL(/\/backoffice\/sign-in/)
    await runResponsiveChecks(page)
  })
})
