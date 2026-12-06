import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { injectE2eAuthCookie } from "../../fixtures/auth"
import { disconnectPrisma, getPrisma } from "../../support/db"
import { runResponsiveChecks } from "../../support/responsive"

function uniqueEmail(prefix: string): string {
  return `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@example.com`
}

test.describe("app/backoffice/(app)/propostas", () => {
  test.setTimeout(180_000)

  let backofficeProfileId: string | null = null
  let backofficeSupabaseId = ""
  let backofficeEmail = ""

  test.beforeAll(async () => {
    const prisma = getPrisma()
    backofficeSupabaseId = randomUUID()
    backofficeEmail = uniqueEmail("e2e.backoffice.propostas")
    const profile = await prisma.profile.create({
      data: {
        supabaseId: backofficeSupabaseId,
        email: backofficeEmail,
        fullName: "E2E Backoffice Propostas",
        role: "backoffice",
        isMaster: false,
      },
      select: { id: true, email: true },
    })
    backofficeProfileId = profile.id

    await prisma.backofficeUser.create({
      data: {
        profileId: profile.id,
        email: profile.email,
        fullAccess: true,
        isActive: true,
      },
    })
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    if (backofficeProfileId) {
      await prisma.backofficeUser
        .deleteMany({ where: { profileId: backofficeProfileId } })
        .catch(() => null)
      await prisma.profile.deleteMany({ where: { id: backofficeProfileId } }).catch(() => null)
    }
    await disconnectPrisma()
  })

  test("redireciona usuário não autenticado para o login do backoffice", async ({ page }) => {
    await page.goto("/backoffice/propostas")
    await expect(page).toHaveURL(/\/backoffice\/sign-in/)
  })

  test("carrega o gerenciador autenticado e passa nas verificações responsivas", async ({
    context,
    page,
  }) => {
    await injectE2eAuthCookie(context, {
      supabaseId: backofficeSupabaseId,
      email: backofficeEmail,
    })

    await page.goto("/backoffice/propostas")
    await expect(page.getByRole("heading", { name: "Propostas comerciais" })).toBeVisible({
      timeout: 60_000,
    })
    await expect(page.getByRole("button", { name: "Nova proposta" })).toBeVisible({
      timeout: 60_000,
    })

    await runResponsiveChecks(page, "/backoffice/propostas")
  })
})
