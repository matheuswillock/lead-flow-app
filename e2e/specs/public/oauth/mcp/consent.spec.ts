import { expect, test } from "@playwright/test"
import { runResponsiveChecks } from "../../../../support/responsive"

test.describe("Consentimento OAuth 2.1 do Corretor Studio MCP", () => {
  test("exibe erro claro quando parâmetros OAuth obrigatórios estão ausentes", async ({ page }) => {
    await page.goto("/oauth/mcp/consent")
    await expect(page.getByRole("alert").filter({ hasText: "Parâmetros OAuth inválidos" })).toBeVisible()
    await runResponsiveChecks(page)
  })

  test("ajusta à altura do dispositivo, filtra times e permite seleção múltipla sem pré-seleção", async ({
    page,
  }) => {
    const teams = Array.from({ length: 20 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      name:
        i === 0
          ? "Time Alfa Corretora"
          : i === 1
            ? "Avalanche de Vendas Unipessoal Ltda"
            : `Corretora Exemplo ${i + 1}`,
      role: i === 0 ? "master" : "manager",
    }))

    await page.route("**/api/oauth/mcp/consent*", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            clientName: "Claude",
            clientId: "cs_mcp_test",
            scopes: ["leads:read", "leads:write"],
            user: { profileId: "p-1", name: "Corretor", email: "corretor@teste.com" },
            teams,
          }),
        })
        return
      }
      await route.continue()
    })

    await page.goto(
      "/oauth/mcp/consent?client_id=cs_mcp_test&redirect_uri=https%3A%2F%2Fclaude.ai%2Fcallback&code_challenge=abc123&code_challenge_method=S256&scope=leads%3Aread+leads%3Awrite"
    )

    await expect(page.getByText("Autorizar Claude")).toBeVisible()
    await expect(page.getByText("Nenhum selecionado")).toBeVisible()
    await expect(page.getByRole("button", { name: /Autorizar acesso/i })).toBeDisabled()

    // Verifica que a página não cria overflow vertical além da altura do dispositivo
    const hasOuterScroll = await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight
    )
    expect(hasOuterScroll).toBe(false)

    // Verifica que a lista é rolável dentro do ScrollArea e sem vazamento horizontal das opções
    const scrollMetrics = await page.evaluate(() => {
      const viewport = document.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement | null
      const firstOption = document.querySelector('[role="option"]') as HTMLElement | null
      const longOption = Array.from(document.querySelectorAll('[role="option"]')).find((el) =>
        el.textContent?.includes("Avalanche de Vendas")
      ) as HTMLElement | undefined
      if (!viewport || !firstOption || !longOption) return null
      viewport.scrollTop = 120
      return {
        scrollHeight: viewport.scrollHeight,
        clientHeight: viewport.clientHeight,
        scrollTopAfter: viewport.scrollTop,
        viewportRight: viewport.getBoundingClientRect().right,
        longOptionRight: longOption.getBoundingClientRect().right,
      }
    })
    expect(scrollMetrics).not.toBeNull()
    expect(scrollMetrics!.scrollHeight).toBeGreaterThan(scrollMetrics!.clientHeight)
    expect(scrollMetrics!.scrollTopAfter).toBeGreaterThan(0)
    expect(scrollMetrics!.longOptionRight).toBeLessThanOrEqual(scrollMetrics!.viewportRight + 1)

    // Seleciona dois times e verifica contador + aria-selected
    await page.getByRole("option", { name: /Time Alfa Corretora/i }).click()
    await page.getByRole("option", { name: /Avalanche de Vendas Unipessoal Ltda/i }).click()

    await expect(page.getByText("2 selecionados")).toBeVisible()
    await expect(
      page.getByRole("option", { name: /Time Alfa Corretora/i })
    ).toHaveAttribute("aria-selected", "true")
    await expect(
      page.getByRole("button", { name: "Autorizar acesso (2 times)" })
    ).toBeEnabled()

    // Filtra times pelo campo SmoothUI FloatInput
    await page.getByLabel("Filtrar times por nome ou perfil").fill("Alfa")
    await expect(page.getByRole("option")).toHaveCount(1)
    await page.getByRole("button", { name: "Limpar filtro de times" }).click()
    await expect(page.getByRole("option")).toHaveCount(20)

    await runResponsiveChecks(page)
  })
})
