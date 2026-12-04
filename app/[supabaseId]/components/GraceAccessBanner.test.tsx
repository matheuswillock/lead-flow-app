import { describe, expect, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"
import type { AccountAccessDecision } from "@/app/api/shared/accountAccessDecision/types"
import { GraceAccessBanner } from "./GraceAccessBanner"
import { resolveGraceBanner } from "./accountAccessRecovery"

const NOW = new Date("2026-12-02T15:00:00.000Z")
const inGrace = (billingGraceUntil: string): AccountAccessDecision => ({ state: "allowed", billingGraceUntil })

describe("resolveGraceBanner", () => {
  test("master em carência vê a faixa com a data limite no fuso de São Paulo", () => {
    expect(resolveGraceBanner(inGrace("2026-12-05T02:59:59.000Z"), true, NOW)).toEqual({
      untilLabel: "04/12/2026",
      isLastDay: false,
    })
  })

  test("virada de 30/11: o fim da carência é 00:00 de 06/12, o último dia de acesso é 05/12", () => {
    const decision = inGrace("2026-12-06T03:00:00.000Z")

    expect(resolveGraceBanner(decision, true, new Date("2026-12-01T15:00:00.000Z"))).toEqual({
      untilLabel: "05/12/2026",
      isLastDay: false,
    })
    expect(resolveGraceBanner(decision, true, new Date("2026-12-05T15:00:00.000Z"))).toEqual({
      untilLabel: "05/12/2026",
      isLastDay: true,
    })
  })

  test("na data limite é o último dia", () => {
    expect(resolveGraceBanner(inGrace("2026-12-02T20:00:00.000Z"), true, NOW)?.isLastDay).toBe(true)
  })

  test("quem não é master, conta em dia, leitura e data inválida não veem a faixa", () => {
    expect(resolveGraceBanner(inGrace("2026-12-04T12:00:00.000Z"), false, NOW)).toBeNull()
    expect(resolveGraceBanner({ state: "allowed" }, true, NOW)).toBeNull()
    expect(resolveGraceBanner({ state: "read_only", reason: "past_due" }, true, NOW)).toBeNull()
    expect(resolveGraceBanner(inGrace("não é data"), true, NOW)).toBeNull()
    expect(resolveGraceBanner(null, true, NOW)).toBeNull()
  })
})

describe("GraceAccessBanner", () => {
  test("mostra o prazo, o texto e o botão para a página de pagamento", () => {
    const markup = renderToStaticMarkup(
      <GraceAccessBanner supabaseId="conta-1" untilLabel="04/12/2026" isLastDay={false} />
    )

    expect(markup).toContain("Assinatura vencida: acesso completo até 04/12/2026")
    expect(markup).toContain("Renove para não entrar em modo somente leitura.")
    expect(markup).toContain('href="/pagamento/conta-1"')
    expect(markup).toContain("Regularizar assinatura")
    expect(markup).not.toContain("border-destructive/50")
  })

  test("no último dia o título e o texto mudam e a faixa usa o tom de alerta", () => {
    const markup = renderToStaticMarkup(
      <GraceAccessBanner supabaseId="conta-1" untilLabel="02/12/2026" isLastDay />
    )

    expect(markup).toContain("Último dia de acesso completo")
    expect(markup).toContain("Depois de hoje a conta passa para somente leitura.")
    expect(markup).toContain("border-destructive/50")
  })

  test("no celular o texto começa recolhido, com botão acessível, e o pagamento fica fora dele", () => {
    const markup = renderToStaticMarkup(
      <GraceAccessBanner supabaseId="conta-1" untilLabel="04/12/2026" isLastDay={false} />
    )
    const tagWith = (testId: string) => markup.match(new RegExp(`<[a-z]+[^>]*data-testid="${testId}"[^>]*>`))?.[0] ?? ""

    expect(tagWith("grace-banner-details")).toContain("max-sm:hidden")
    expect(tagWith("grace-banner-toggle")).toContain('aria-expanded="false"')
    expect(tagWith("grace-banner-toggle")).toContain('aria-controls="grace-banner-details"')
    const detailsEnd = markup.indexOf("</p>", markup.indexOf('data-testid="grace-banner-details"'))
    expect(markup.indexOf("/pagamento/conta-1")).toBeGreaterThan(detailsEnd)
  })
})
