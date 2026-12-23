import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { injectE2eAuthCookie } from "../../../fixtures/auth";
import { disconnectPrisma, getPrisma } from "../../../support/db";
import { hardDeleteBackofficeLeadsByIds } from "../../../support/lead-hard-delete";
import { runResponsiveChecks } from "../../../support/responsive";

/** Lixeira do próprio backoffice: seleção, lote com resultado por lead e nenhuma exclusão definitiva. */
test.describe("app/backoffice/(app)/crm/leads-excluidos", () => {
  test.setTimeout(120_000);

  const token = randomUUID().slice(0, 8).toUpperCase();
  const names = [`Lixeira CRM ${token} A`, `Lixeira CRM ${token} B`];
  let backofficeSupabaseId = "";
  let backofficeEmail = "";
  let backofficeProfileId: string | null = null;
  const leadIds: string[] = [];

  test.beforeAll(async () => {
    const prisma = getPrisma();
    backofficeSupabaseId = randomUUID();
    backofficeEmail = `e2e.backoffice.lixeira.${Date.now()}@example.com`;
    const profile = await prisma.profile.create({
      data: {
        supabaseId: backofficeSupabaseId,
        email: backofficeEmail,
        fullName: "E2E Backoffice Lixeira",
        role: "backoffice",
        isMaster: false,
      },
      select: { id: true },
    });
    backofficeProfileId = profile.id;
    await prisma.backofficeUser.create({
      data: { profileId: profile.id, email: backofficeEmail, fullAccess: true, isActive: true },
    });

    for (const name of names) {
      const lead = await prisma.backofficeLead.create({
        data: { name, deletedAt: new Date(), deletedByProfileId: profile.id },
        select: { id: true },
      });
      leadIds.push(lead.id);
    }
  });

  test.afterAll(async () => {
    const prisma = getPrisma();
    await hardDeleteBackofficeLeadsByIds(prisma, leadIds).catch(() => null);
    if (backofficeProfileId) {
      await prisma.backofficeUser.deleteMany({ where: { profileId: backofficeProfileId } }).catch(() => null);
      await prisma.profile.deleteMany({ where: { id: backofficeProfileId } }).catch(() => null);
    }
    await disconnectPrisma();
  });

  test.beforeEach(async ({ context }) => {
    await injectE2eAuthCookie(context, { supabaseId: backofficeSupabaseId, email: backofficeEmail });
  });

  test("seleciona dois leads, restaura em lote e informa o resultado", async ({ page }) => {
    await page.goto(`/backoffice/crm/leads-excluidos?q=${token}`);
    await expect(page.getByRole("heading", { name: "Leads excluídos" })).toBeVisible({ timeout: 60_000 });

    // O menu traz o lead completo e Restaurar; no backoffice não há exclusão definitiva.
    await page.getByRole("button", { name: `Mais ações para ${names[0]}` }).click();
    await expect(page.getByRole("menuitem", { name: "Restaurar", exact: true })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Excluir definitivamente" })).toHaveCount(0);
    await page.getByRole("menuitem", { name: "Ver lead completo" }).click();
    const card = page.getByRole("dialog", { name: names[0] });
    await expect(card.getByText("Nome Completo")).toBeVisible({ timeout: 30_000 });
    await expect(card.getByRole("textbox")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);

    for (const name of names) {
      await page.getByRole("checkbox", { name: `Selecionar ${name}` }).check();
    }
    await page.getByRole("button", { name: "Restaurar 2 leads" }).click();

    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Restaurar 2 leads" }).click();

    await expect(page.getByRole("status").filter({ hasText: "2 leads restaurados." })).toBeVisible();
    for (const name of names) {
      await expect(page.getByRole("row", { name: new RegExp(name) })).toHaveCount(0);
    }
  });

  test("layout responsivo sem rolagem horizontal", async ({ page }) => {
    await page.goto("/backoffice/crm/leads-excluidos");
    await expect(page.getByRole("heading", { name: "Leads excluídos" })).toBeVisible({ timeout: 60_000 });
    await runResponsiveChecks(page);
  });
});
