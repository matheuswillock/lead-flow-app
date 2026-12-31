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
  let productId: string | null = null
  const productName = `E2E Produto ${randomUUID().slice(0, 8)}`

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

    // Com a lista vazia, os botões de cada proposta não eram medidos.
    const product = await prisma.backofficeProduct.create({
      data: { name: productName, type: "PLAN" },
      select: { id: true },
    })
    productId = product.id
    await prisma.backofficeProposal.create({
      data: {
        publicCode: `E2E${randomUUID().replace(/-/g, "").slice(0, 14)}`,
        productId: product.id,
        title: "Proposta E2E",
        recipients: ["Destinatário E2E"],
        deliverablesJson: [],
        totalCents: 100_000,
        whatsappPhone: "5511999999999",
        whatsappMessage: "Olá",
        expiresAt: new Date(Date.now() + 7 * 86_400_000),
      },
    })
  })

  test.afterAll(async () => {
    const prisma = getPrisma()
    if (productId) {
      await prisma.backofficeProposal.deleteMany({ where: { productId } }).catch(() => null)
      await prisma.backofficeProduct.deleteMany({ where: { id: productId } }).catch(() => null)
    }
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

    const proposalRow = page.getByRole("row", { name: new RegExp(productName) })
    await expect(proposalRow.getByRole("button", { name: "Copiar link" })).toBeVisible({ timeout: 60_000 })

    await runResponsiveChecks(page)
  })
})
