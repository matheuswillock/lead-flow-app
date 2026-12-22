import { expect, test } from "@playwright/test";
import { injectE2eAuthCookie } from "../../fixtures/auth";
import { E2E_MASTER_SUPABASE_ID } from "../../support/e2e-ids";
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db";
import { hardDeleteLeadsByIds } from "../../support/lead-hard-delete";
import { WHATS_NEW_VERSION } from "../../../components/whats-new-modal";
import { runResponsiveChecks } from "../../support/responsive";

/**
 * Tela Comissões: venda finalizada no CRM vira comissão com os dados já
 * preenchidos; cada 100% vira uma parcela mensal a partir da vigência; a
 * parcela é marcada como recebida no detalhe. SDR e closer são membros do time.
 */

const SALE_LEAD_ID = "e2e30000-0000-4000-8000-000000000501";
const SALE_LEAD_CODE = "E2ELEADCOMISSAO01";
const SALE_CLIENT = "Padaria E2E Comissões LTDA";

async function seedCrmSale() {
  const prisma = getPrisma();
  const profile = await findE2eMasterProfile();
  if (!profile) throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
  if (!profile.activeTeamId) throw new Error("Team E2E não encontrado");
  const teamId = profile.activeTeamId;

  await prisma.commissionEntry.deleteMany({ where: { teamId, clientName: SALE_CLIENT } });
  await hardDeleteLeadsByIds(prisma, [SALE_LEAD_ID]);
  await prisma.lead.create({
    data: {
      id: SALE_LEAD_ID,
      leadCode: SALE_LEAD_CODE,
      managerId: profile.id,
      teamId,
      closerId: profile.id,
      status: "contract_finalized",
      name: SALE_CLIENT,
      createdBy: profile.id,
      updatedBy: profile.id,
      ticket: 1500,
    },
  });
  await prisma.leadFinalized.create({
    data: {
      leadId: SALE_LEAD_ID,
      finalizedDateAt: new Date(),
      startDateAt: new Date(`${new Date().getFullYear()}-01-10T12:00:00.000Z`),
      duration: 3,
      amount: 1500,
      contractType: "corporate",
      closerId: profile.id,
      operadora: "Bradesco",
    },
  });

  return { teamId };
}

test.describe("app/[supabaseId]/comissoes", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(180_000);

  test.beforeEach(async ({ context }) => {
    const profile = await findE2eMasterProfile();
    expect(profile, "Seed E2E ausente — rode `bun run db:seed:e2e`").not.toBeNull();
    await injectE2eAuthCookie(context);
    await context.addInitScript(
      ({ supabaseId, version }: { supabaseId: string; version: string }) => {
        window.localStorage.setItem(`whats-new:seen:${version}:${supabaseId}`, "true");
      },
      { supabaseId: E2E_MASTER_SUPABASE_ID, version: WHATS_NEW_VERSION },
    );
  });

  test.afterAll(async () => {
    const prisma = getPrisma();
    await prisma.commissionEntry.deleteMany({ where: { clientName: SALE_CLIENT } });
    await hardDeleteLeadsByIds(prisma, [SALE_LEAD_ID]);
    await disconnectPrisma();
  });

  test("lança a comissão de uma venda do CRM e marca a 1ª parcela como recebida", async ({ page }) => {
    const { teamId } = await seedCrmSale();

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/comissoes`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Comissões", level: 1 })).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: /vendas? do CRM/ }).click();
    const salesSheet = page.getByRole("dialog", { name: "Vendas do CRM sem comissão" });
    await expect(salesSheet.getByText(SALE_CLIENT)).toBeVisible();
    await salesSheet
      .getByRole("listitem")
      .filter({ hasText: SALE_CLIENT })
      .getByRole("button", { name: "Lançar" })
      .click();

    const form = page.getByRole("dialog", { name: "Lançar comissão" });
    await expect(form.getByLabel("Cliente")).toHaveValue(SALE_CLIENT);
    await expect(form.getByLabel("Operadora")).toHaveValue("Bradesco");
    await form.getByLabel("Comissão (%)").fill("280");
    await expect(form.getByText("Prévia das parcelas")).toBeVisible();
    await expect(form.getByText("R$ 4.200,00")).toBeVisible();

    const createResponse = page.waitForResponse(
      (response) => new URL(response.url()).pathname.endsWith("/commissions") && response.request().method() === "POST",
    );
    await form.getByRole("button", { name: "Lançar comissão" }).click();
    expect((await createResponse).status()).toBe(201);
    await expect(page.getByText("Comissão lançada.")).toBeVisible();

    const prisma = getPrisma();
    const saved = await prisma.commissionEntry.findFirst({
      where: { teamId, clientName: SALE_CLIENT },
      select: { leadFinalizedId: true, installments: { select: { number: true, percent: true }, orderBy: { number: "asc" } } },
    });
    expect(saved?.leadFinalizedId).not.toBeNull();
    expect(saved?.installments.map((item) => Number(item.percent))).toEqual([100, 100, 80]);

    await page.getByRole("button", { name: SALE_CLIENT }).first().click();
    const detail = page.getByRole("dialog", { name: SALE_CLIENT });
    await detail.getByRole("button", { name: "Marcar recebida" }).first().click();
    await expect(page.getByText("Parcela marcada como recebida.")).toBeVisible();
    await expect(detail.getByRole("button", { name: "Desfazer" })).toBeVisible();

    const firstInstallment = await prisma.commissionInstallment.findFirst({
      where: { entry: { teamId, clientName: SALE_CLIENT }, number: 1 },
      select: { status: true },
    });
    expect(firstInstallment?.status).toBe("received");
  });

  test("edita a comissão preservando parcela recebida e exclui pelo detalhe", async ({ page }) => {
    const prisma = getPrisma();
    const profile = await findE2eMasterProfile();
    if (!profile?.activeTeamId) throw new Error("Team E2E não encontrado");
    const teamId = profile.activeTeamId;

    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/comissoes`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Comissões", level: 1 })).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: SALE_CLIENT }).first().click();
    const detail = page.getByRole("dialog", { name: SALE_CLIENT });
    await detail.getByRole("button", { name: "Editar" }).click();

    const editForm = page.getByRole("dialog", { name: "Editar comissão" });
    await editForm.getByLabel("Comissão (%)").fill("350");
    await expect(editForm.getByText("R$ 5.250,00")).toBeVisible();

    const updateResponse = page.waitForResponse(
      (response) => /\/commissions\/[^/]+$/.test(new URL(response.url()).pathname) && response.request().method() === "PATCH",
    );
    await editForm.getByRole("button", { name: "Salvar" }).click();
    expect((await updateResponse).status()).toBe(200);
    await expect(page.getByText("Comissão atualizada.")).toBeVisible();

    const updated = await prisma.commissionEntry.findFirst({
      where: { teamId, clientName: SALE_CLIENT },
      select: {
        id: true,
        installments: { select: { number: true, percent: true, status: true }, orderBy: { number: "asc" } },
      },
    });
    expect(updated?.installments.map((item) => [Number(item.percent), item.status])).toEqual([
      [100, "received"],
      [100, "pending"],
      [100, "pending"],
      [50, "pending"],
    ]);

    await page.getByRole("button", { name: SALE_CLIENT }).first().click();
    await detail.getByRole("button", { name: "Excluir" }).click();
    const confirmDialog = page.getByRole("alertdialog");
    const deleteResponse = page.waitForResponse(
      (response) => /\/commissions\/[^/]+$/.test(new URL(response.url()).pathname) && response.request().method() === "DELETE",
    );
    await confirmDialog.getByRole("button", { name: "Excluir" }).click();
    expect((await deleteResponse).status()).toBe(200);
    await expect(page.getByText("Comissão excluída.")).toBeVisible();

    const afterDelete = await prisma.commissionEntry.findFirst({ where: { id: updated?.id } });
    expect(afterDelete).toBeNull();
  });

  test("responsivo: mobile-first sem overflow, touch targets e reduced-motion", async ({ page }) => {
    await page.goto(`/${E2E_MASTER_SUPABASE_ID}/comissoes`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Comissões", level: 1 })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("A receber", { exact: true })).toBeVisible({ timeout: 30_000 });
    await runResponsiveChecks(page, {
      touchTargets: { selector: '[data-page="comissoes"] button, [data-page="comissoes"] [role="combobox"]' },
    });
  });
});
