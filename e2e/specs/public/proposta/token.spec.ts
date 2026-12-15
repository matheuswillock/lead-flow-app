import { expect, test, type Locator } from "@playwright/test";
import { contrastRatio, runResponsiveChecks } from "../../../support/responsive";

const PROPOSAL_PATH = "/proposta/jJ8QE3npYVNdYM7fX5KNPz";
const CTA_NAME = "Quero fazer parte do Corretor Studio";

/** Contraste do texto contra o primeiro ancestral com fundo opaco. */
async function measuredContrast(locator: Locator): Promise<number> {
  const { color, background } = await locator.evaluate((element) => {
    let node: Element | null = element;
    let bg = "rgba(0, 0, 0, 0)";
    while (node) {
      const value = getComputedStyle(node).backgroundColor;
      if (value && value !== "rgba(0, 0, 0, 0)" && value !== "transparent") {
        bg = value;
        break;
      }
      node = node.parentElement;
    }
    return { color: getComputedStyle(element).color, background: bg };
  });
  return contrastRatio(color, background);
}

test.describe("app/proposta/[token]", () => {
  test("mostra a proposta nominal com valores e CTA do WhatsApp", async ({ page }) => {
    const response = await page.goto(PROPOSAL_PATH);
    expect(response?.status()).toBe(200);

    await expect(page.getByRole("heading", { level: 1 })).toContainText("Leads PME na sua agenda");
    await expect(page.getByText("Gabriel Mendes e Bruno Munaro").first()).toBeVisible();

    const ctas = page.getByRole("link", { name: CTA_NAME });
    await expect(ctas).toHaveCount(2);
    for (const cta of await ctas.all()) {
      await expect(cta).toHaveAttribute("href", /^https:\/\/wa\.me\/5511939534668\?text=/);
    }

    const investimento = page.locator("#investimento");
    await expect(investimento.getByText(/R\$\s*9\.600/).first()).toBeVisible();
    await expect(investimento.getByText(/R\$\s*3\.200/).first()).toBeVisible();
    await expect(investimento.getByText(/6x de R\$\s*1\.600/)).toBeVisible();
    const inclusion = investimento.locator("dt", { hasText: "Acesso ao Corretor Studio" });
    await expect(inclusion).toBeVisible();
    await expect(inclusion.locator("xpath=following-sibling::dd")).toHaveText("Incluso");

    const kanban = page.getByRole("img", { name: /Kanban do Corretor Studio/ });
    await kanban.scrollIntoViewIfNeeded();
    await expect(kanban).toBeVisible();
    await expect.poll(() => kanban.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    for (const module of ["CRM", "Kanban", "Pipeline", "Simulador de planos", "Gestão de carteira"]) {
      await expect(page.getByRole("heading", { name: module, exact: true })).toBeVisible();
    }
  });

  test("fica fora dos buscadores", async ({ page }) => {
    await page.goto(PROPOSAL_PATH);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  // Com cacheComponents o status já foi enviado quando notFound() roda (igual a /recursos/[slug]);
  // o que protege a proposta é a página de não encontrada sem nenhum dado dela.
  test("mostra não encontrada para token desconhecido, sem dados da proposta", async ({ page }) => {
    await page.goto("/proposta/token-que-nao-existe");
    await expect(page.getByText(/não encontrada/i).first()).toBeVisible();
    await expect(page.getByText("Gabriel Mendes")).toHaveCount(0);
    await expect(page.getByRole("link", { name: CTA_NAME })).toHaveCount(0);
  });

  test("mantém contraste legível nos textos e CTAs", async ({ page }) => {
    await page.goto(PROPOSAL_PATH);
    const samples = [
      page.getByRole("heading", { level: 1 }),
      page.locator("main p").first(),
      page.getByRole("link", { name: CTA_NAME }).first(),
      page.getByRole("link", { name: CTA_NAME }).last(),
      page.locator("#investimento p").first(),
      page.getByText(/^Plano de 3 meses$/),
      page.locator("ol li span").first(),
      page.locator("ol li span").last(),
    ];
    for (const sample of samples) {
      expect(await measuredContrast(sample)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("não estoura a largura em telas pequenas", async ({ page }) => {
    await page.goto(PROPOSAL_PATH);
    await runResponsiveChecks(page);
  });
});
