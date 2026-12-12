import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../../fixtures/auth"
import { E2E_MASTER_SUPABASE_ID } from "../../../support/e2e-ids"
import { disconnectPrisma, findE2eMasterProfile } from "../../../support/db"
import { WHATS_NEW_VERSION } from "../../../../components/whats-new-modal"
import { runResponsiveChecks } from "../../../support/responsive"

test.describe("app/[supabaseId]/whatsapp/configuracoes", () => {
  test.setTimeout(180_000)

  test.beforeEach(async ({ context }) => {
    const profile = await findE2eMasterProfile()
    expect(profile, "Seed E2E ausente — rode `bun run db:seed:e2e`").not.toBeNull()
    await injectE2eAuthCookie(context)
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true")
      },
      { supabaseId: E2E_MASTER_SUPABASE_ID, version: WHATS_NEW_VERSION },
    )
  })

  test.afterAll(async () => {
    await disconnectPrisma()
  })

  test("renderiza configurações do WhatsApp Studio e passa nas verificações responsivas", async ({
    page,
  }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/whatsapp/configuracoes`)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 })
    await runResponsiveChecks(page)
  })
})
