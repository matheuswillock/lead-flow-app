import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { injectE2eAuthCookie } from "../../../../fixtures/auth";
import { disconnectPrisma, getPrisma } from "../../../../support/db";
import { hardDeleteBackofficeLeadsByIds } from "../../../../support/lead-hard-delete";
import { assertTouchTargets, runResponsiveChecks } from "../../../../support/responsive";

/**
 * Aba Faturas do cliente e detalhe da fatura: cobranças do provedor atual, histórico e baixa externa.
 * O provedor é fictício de propósito: a tela não pode depender do nome de nenhum.
 */
test.describe("app/backoffice/(app)/clients/[masterId]/invoices", () => {
  test.describe.configure({ mode: "serial" });
  test.setTimeout(120_000);

  const PROVIDER = "OUTRO_PSP";
  const PROVIDER_LABEL = "Outro Psp";
  const token = randomUUID().slice(0, 8);
  const operator = { supabaseId: randomUUID(), email: `e2e.backoffice.faturas.${token}@example.com` };
  const clientEmail = `e2e.cliente.faturas.${token}@example.com`;
  const renewal = { firstAttempt: randomUUID(), lastAttempt: randomUUID() };
  let operatorId = "";
  let masterId = "";
  let emptyMasterId = "";
  let leadId = "";

  const day = 24 * 60 * 60_000;
  const daysAgo = (days: number) => new Date(Date.now() - days * day);

  test.beforeAll(async () => {
    const prisma = getPrisma();
    const profile = await prisma.profile.create({
      data: { ...operator, fullName: "E2E Backoffice Faturas", role: "backoffice", isMaster: false },
      select: { id: true },
    });
    operatorId = profile.id;
    await prisma.backofficeUser.create({
      data: { profileId: profile.id, email: operator.email, fullAccess: true, isActive: true },
    });

    const createMaster = (email: string) =>
      prisma.profile.create({
        data: {
          email,
          fullName: `Cliente Faturas ${token}`,
          role: "manager",
          isMaster: true,
          subscriptionStatus: "past_due",
          subscriptionCycle: "monthly",
          subscriptionNextDueDate: daysAgo(3),
        },
        select: { id: true },
      });
    masterId = (await createMaster(clientEmail)).id;
    emptyMasterId = (await createMaster(`vazio.${clientEmail}`)).id;

    const lead = await prisma.backofficeLead.create({
      data: { name: `Lead ${token}`, email: clientEmail },
      select: { id: true },
    });
    leadId = lead.id;
    await prisma.backofficeAdhesion.create({
      data: {
        leadId,
        fullName: "Cliente",
        phone: "11999999999",
        cycle: "monthly",
        monthlyBaseAmount: 100,
        monthlyExtraTeamsAmount: 0,
        monthlyExtraUsersAmount: 0,
        monthlyTotalAmount: 100,
        totalAmount: 100,
        tokenHash: `hash-${token}`,
        tokenPreview: token,
        expiresAt: new Date(Date.now() + day),
        status: "paid",
        paidAt: daysAgo(40),
        createdProfileId: masterId,
        providerPayments: {
          create: {
            amountCents: 10_000,
            status: "completed",
            provider: PROVIDER,
            providerEnvironment: "DEV",
            idempotencyKey: `adh-${token}`,
            payerName: "Cliente",
            payerEmail: clientEmail,
            payerTaxId: "00000000000",
            payerCellphone: "11999999999",
            createdAt: daysAgo(40),
            confirmedAt: daysAgo(40),
            completedAt: daysAgo(40),
          },
        },
      },
    });
    await prisma.billingGracePayment.createMany({
      data: [
        { id: renewal.firstAttempt, createdAt: daysAgo(2), failureReason: "Cartão recusado pelo emissor" },
        { id: renewal.lastAttempt, createdAt: daysAgo(1), failureReason: "Saldo insuficiente" },
      ].map((attempt) => ({
        ...attempt,
        accountId: masterId,
        cycle: "monthly" as const,
        amountCents: 15_000,
        effectivePriceCents: 15_000,
        status: "failed" as const,
        provider: PROVIDER,
        providerEnvironment: "DEV",
        idempotencyKey: `renew-${attempt.id}`,
      })),
    });
    await prisma.backofficeEmailDispatch.create({
      data: {
        profileId: masterId,
        recipientEmail: clientEmail,
        recipientKind: "account",
        provider: "resend",
        category: "subscription_notification",
        subject: "Sua renovação não foi concluída",
        status: "delivered",
        sourceType: "billing_grace_payment",
        sourceId: renewal.firstAttempt,
        sentAt: daysAgo(1.5),
        events: { create: { type: "delivered", occurredAt: daysAgo(1.4) } },
      },
    });
  });

  test.afterAll(async () => {
    const prisma = getPrisma();
    const masterIds = [masterId, emptyMasterId].filter(Boolean);
    await prisma.billingGracePayment.deleteMany({ where: { accountId: { in: masterIds } } }).catch(() => null);
    if (leadId) {
      await prisma.backofficeAdhesion.deleteMany({ where: { leadId } }).catch(() => null);
      await hardDeleteBackofficeLeadsByIds(prisma, [leadId]).catch(() => null);
    }
    await prisma.profile.deleteMany({ where: { id: { in: masterIds } } }).catch(() => null);
    await prisma.backofficeUser.deleteMany({ where: { profileId: operatorId } }).catch(() => null);
    await prisma.profile.deleteMany({ where: { id: operatorId } }).catch(() => null);
    await disconnectPrisma();
  });

  test.beforeEach(async ({ context }) => {
    await injectE2eAuthCookie(context, operator);
  });

  async function openInvoices(page: Page, clientId = masterId) {
    await page.goto(`/backoffice/clients/${clientId}?tab=invoices`);
    await expect(page.getByRole("combobox", { name: "Filtrar por status" })).toBeVisible({ timeout: 60_000 });
  }

  const tableRows = (page: Page) => page.getByTestId("invoice-table").getByRole("row");

  test("lista as faturas do provedor atual e filtra as não concluídas", async ({ page }) => {
    await openInvoices(page);

    // Cabeçalho + adesão paga + renovação (duas tentativas, uma fatura).
    await expect(tableRows(page)).toHaveCount(3);
    await expect(tableRows(page).filter({ hasText: "Paga" })).toContainText(PROVIDER_LABEL);
    await expect(tableRows(page).filter({ hasText: "Recusada" })).toContainText("R$ 150,00");
    await expect(page.getByTestId("invoice-summary")).toContainText("Pagas: 1");
    await expect(page.getByTestId("invoice-summary")).toContainText("Canceladas e não concluídas: 1");

    await page.getByRole("combobox", { name: "Filtrar por status" }).click();
    await page.getByRole("option", { name: "Canceladas e não concluídas" }).click();
    await expect(tableRows(page)).toHaveCount(2);
    await expect(tableRows(page).nth(1)).toContainText("Recusada");
  });

  test("detalhe mostra tentativas e e-mails no histórico", async ({ page }) => {
    await openInvoices(page);
    await tableRows(page).filter({ hasText: "Recusada" }).getByRole("button").click();
    await page.getByRole("menuitem", { name: "Visualizar" }).click();

    const history = page.getByTestId("invoice-history");
    await expect(history.getByRole("listitem").filter({ hasText: "Tentativa de pagamento" })).toHaveCount(2, {
      timeout: 60_000,
    });
    await expect(history).toContainText("Motivo: Cartão recusado pelo emissor");
    await expect(history).toContainText("Sua renovação não foi concluída");
    await expect(history).toContainText(`Para ${clientEmail}`);
    await runResponsiveChecks(page);
  });

  test("envia vários comprovantes na baixa externa", async ({ page }) => {
    const uploads: string[] = [];
    let settlement: unknown = null;
    let requestedPath = "";
    await page.route("**/payment-proofs", async (route) => {
      uploads.push(route.request().postDataBuffer()?.toString("latin1") ?? "");
      await route.fulfill({ json: { isValid: true, result: { fileName: `comprovante-${uploads.length}.pdf` } } });
    });
    await page.route("**/external-payment", async (route) => {
      settlement = route.request().postDataJSON();
      requestedPath = decodeURIComponent(new URL(route.request().url()).pathname);
      await route.fulfill({ json: { isValid: true, successMessages: ["Baixa simulada"], errorMessages: [], result: {} } });
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await openInvoices(page);
    await page.getByRole("button", { name: "Ações da fatura Assinatura" }).filter({ visible: true }).click();
    await page.getByRole("menuitem", { name: "Marcar como paga externamente" }).click();

    const file = (name: string, mimeType = "application/pdf") => ({ name, mimeType, buffer: Buffer.from(`%PDF ${name}`) });
    const dialog = page.getByRole("dialog");
    const input = dialog.getByLabel("Comprovantes (opcional)");
    await dialog.getByLabel(/Referência/).fill("TED-ARQUIVO");
    await input.setInputFiles(file("nota.txt", "text/plain"));
    await expect(dialog.getByRole("alert")).toContainText("PDF, JPG, PNG ou WebP");
    await input.setInputFiles([1, 2, 3, 4, 5, 6].map((n) => file(`recibo-${n}.pdf`)));
    await expect(dialog.getByText("5 de 5 anexos")).toBeVisible();
    await expect(dialog.getByRole("alert")).toContainText("recibo-6.pdf ficou de fora");
    await assertTouchTargets(page, { selector: '[role="dialog"] form button' });
    for (const n of [2, 4]) await dialog.getByRole("button", { name: `Remover recibo-${n}.pdf` }).click();
    await dialog.getByRole("button", { name: "Confirmar pagamento" }).click();

    await expect(page.getByText("Baixa simulada")).toBeVisible();
    expect(requestedPath).toContain(`/invoices/renewal:${renewal.lastAttempt}/external-payment`);
    expect(uploads).toHaveLength(3);
    for (const n of [1, 3, 5]) expect(uploads.some((body) => body.includes(`%PDF recibo-${n}.pdf`))).toBe(true);
    expect(settlement).toMatchObject({ reference: "TED-ARQUIVO" });
    expect((settlement as { proofFileNames: string[] }).proofFileNames.sort()).toEqual([1, 2, 3].map((n) => `comprovante-${n}.pdf`));
  });

  test("baixa externa quita a renovação e aparece no histórico", async ({ page }) => {
    await page.goto(`/backoffice/clients/${masterId}/invoices/${encodeURIComponent(`renewal:${renewal.lastAttempt}`)}`);
    await page.getByRole("button", { name: "Mais ações" }).click({ timeout: 60_000 });
    await page.getByRole("menuitem", { name: "Marcar como paga externamente" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Referência/).fill("TED-E2E-1");
    await dialog.getByRole("button", { name: "Confirmar pagamento" }).click();

    await expect(page.getByTestId("invoice-history")).toContainText("Baixa externa registrada", { timeout: 60_000 });
    await expect(page.getByTestId("invoice-history")).toContainText("Referência: TED-E2E-1");
    await expect(page.getByTestId("invoice-history")).toContainText("Motivo: Saldo insuficiente");
    await expect(page.getByTestId("invoice-history").getByText("Paga", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Pago externamente", { exact: true })).toBeVisible();

    const prisma = getPrisma();
    const payment = await prisma.billingGracePayment.findUniqueOrThrow({ where: { id: renewal.lastAttempt } });
    const client = await prisma.profile.findUniqueOrThrow({
      where: { id: masterId },
      select: { subscriptionStatus: true, subscriptionNextDueDate: true },
    });
    expect(payment.status).toBe("completed");
    expect(payment.externalPayment).toMatchObject({ reference: "TED-E2E-1", operatorId });
    expect(client.subscriptionStatus).toBe("active");
    expect(client.subscriptionNextDueDate?.getTime()).toBeGreaterThan(Date.now());
  });

  test("avisa quando a lista está incompleta e oferece nova tentativa quando falha", async ({ page }) => {
    let attempt = 0;
    await page.route(/\/platform-users\/[^/]+\/invoices\?/, async (route) => {
      attempt += 1;
      if (attempt === 1) {
        await route.fulfill({ status: 500, json: { isValid: false, errorMessages: ["fora do ar"], result: null } });
        return;
      }
      const response = await route.fetch();
      const payload = await response.json();
      payload.result.incompleteSources = ["provider_charges"];
      await route.fulfill({ response, json: payload });
    });

    await openInvoices(page);
    await page.getByRole("button", { name: "Tentar novamente" }).click();
    await expect(page.getByText("Esta lista está incompleta")).toBeVisible();
    await expect(tableRows(page)).toHaveCount(3);
  });

  test("explica a lista vazia e cabe no celular", async ({ page }) => {
    await openInvoices(page, emptyMasterId);
    await expect(page.getByText("Nenhuma fatura para este cliente")).toBeVisible();

    await page.setViewportSize({ width: 375, height: 812 });
    await openInvoices(page);
    await expect(page.getByTestId("invoice-cards").getByRole("listitem")).toHaveCount(2);
    await runResponsiveChecks(page, {
      touchTargets: { selector: '[role="tabpanel"] button, [role="tabpanel"] a[href]' },
    });
  });
});
