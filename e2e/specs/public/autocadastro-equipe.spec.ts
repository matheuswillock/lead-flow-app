import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { disconnectPrisma, findE2eMasterProfile, getPrisma } from "../../support/db";
import { runResponsiveChecks } from "../../support/responsive";

const DAY_MS = 86_400_000;

async function createLink(expiresAt = new Date(Date.now() + DAY_MS)) {
  const master = await findE2eMasterProfile();
  if (!master?.activeTeamId) throw new Error("Seed E2E ausente — rode `bun run db:seed:e2e`");
  return getPrisma().teamRegistrationLink.create({
    data: {
      token: `e2e-${randomUUID()}${randomUUID()}`.slice(0, 43),
      accountId: master.id,
      teamId: master.activeTeamId,
      createdByProfileId: master.id,
      expiresAt,
    },
    select: { id: true, token: true },
  });
}

test.describe("autocadastro do funcionário pelo link", () => {
  test.describe.configure({ timeout: 90_000 });
  const linkIds: string[] = [];

  test.afterAll(async () => {
    // Os pedidos saem junto com o link.
    await getPrisma().teamRegistrationLink.deleteMany({ where: { id: { in: linkIds } } });
    await disconnectPrisma();
  });

  test("sem login, envia os três dados e o pedido espera aprovação sem criar usuário", async ({ page }) => {
    const link = await createLink();
    linkIds.push(link.id);
    const email = `aline.${randomUUID().slice(0, 8)}@example.com`;
    await page.goto(`/cadastro/${link.token}`);
    await expect(page.getByRole("heading", { name: /Seu cadastro na equipe/ })).toBeVisible({ timeout: 60_000 });

    await page.getByRole("button", { name: "Enviar cadastro" }).click();
    await expect(page.getByText("Informe nome e sobrenome.")).toBeVisible();
    await expect(page.getByLabel("Nome completo")).toBeFocused();

    await page.getByLabel("Nome completo").fill("Aline Barros");
    await page.getByLabel("Telefone").fill("11977770001");
    await page.getByLabel("E-mail").fill(email.toUpperCase());
    await page.getByRole("button", { name: "Enviar cadastro" }).click();
    await expect(page.getByRole("heading", { name: "Cadastro enviado" })).toBeVisible();

    const requests = await getPrisma().teamRegistrationRequest.findMany({
      where: { linkId: link.id },
      select: { fullName: true, email: true, phone: true, status: true },
    });
    expect(requests).toEqual([{ fullName: "Aline Barros", email, phone: "11977770001", status: "pending" }]);
    expect(await getPrisma().profile.count({ where: { email } })).toBe(0);
  });

  test("link vencido ou inexistente não abre o formulário", async ({ page }) => {
    const expired = await createLink(new Date(Date.now() - DAY_MS));
    linkIds.push(expired.id);
    for (const token of [expired.token, "token-que-nao-existe-token-que-nao-existe-0"]) {
      await page.goto(`/cadastro/${token}`);
      await expect(page.getByRole("heading", { name: "Este link não está mais ativo" })).toBeVisible({ timeout: 60_000 });
      await expect(page.getByLabel("Nome completo")).toHaveCount(0);
    }
  });

  test("responsivo: mobile-first sem overflow, touch targets e reduced-motion", async ({ page }) => {
    const link = await createLink();
    linkIds.push(link.id);
    await page.goto(`/cadastro/${link.token}`);
    await expect(page.getByRole("button", { name: "Enviar cadastro" })).toBeVisible({ timeout: 60_000 });
    await runResponsiveChecks(page);
  });
});
