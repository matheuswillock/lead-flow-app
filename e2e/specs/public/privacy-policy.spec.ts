import { expect, test } from "@playwright/test";
import { runResponsiveChecks } from "../../support/responsive";

test.describe("app/privacy-policy", () => {
  test("explica o suporte da equipe e a titularidade dos dados de leads", async ({ page }) => {
    await page.goto("/privacy-policy");

    await expect(page.getByRole("heading", { level: 1, name: "Política de Privacidade" })).toBeVisible();
    await expect(page.getByText("Última atualização: 11/11/2026")).toBeVisible();

    await expect(
      page.getByText("a equipe de suporte do Corretor Studio pode acessar a sua conta", { exact: false }),
    ).toBeVisible();

    const ownership = page.locator("article", {
      has: page.getByRole("heading", { name: "4. Dados de leads e clientes" }),
    });
    await expect(ownership).toContainText("pertencem ao cliente contratante");

    await expect(page.getByRole("heading", { name: "13. Contato" })).toBeVisible();
  });

  test("o trecho de suporte não fala em registro do acesso", async ({ page }) => {
    await page.goto("/privacy-policy");

    const item = page.getByText("a equipe de suporte do Corretor Studio pode acessar a sua conta", { exact: false });
    await expect(item).toBeVisible();
    await expect(item).not.toContainText(/registrad/i);
  });

  test("no celular não estoura a largura e mantém alvos de toque de 44px", async ({ page }) => {
    await page.goto("/privacy-policy");
    await expect(page.getByRole("heading", { level: 1, name: "Política de Privacidade" })).toBeVisible();

    await runResponsiveChecks(page);
  });
});
