import { afterEach, describe, expect, it } from "bun:test"
import { ActivityType } from "@prisma/client"
import { cleanup, render, screen, within } from "@testing-library/react"
import type { LeadActivityResponseDTO } from "@/app/api/v1/leads/DTO/leadResponseDTO"
import { ActivityCard } from "./ActivityCard"
import { ACTIVITY_KINDS } from "./activityKinds"

const ORDER = ["header", "title", "description", "content", "links", "footer"]

function activityOf(overrides: Partial<LeadActivityResponseDTO>): LeadActivityResponseDTO {
  return {
    id: "act-1",
    type: "note",
    body: "Texto da atividade",
    payload: null,
    createdAt: "2026-12-30T18:20:00.000Z",
    author: { id: "u-1", fullName: "Ana Maria Souza", email: "ana@horizonte.com.br", avatarUrl: null },
    ...overrides,
  }
}

function renderCard(overrides: Partial<LeadActivityResponseDTO>, supabaseId = "conta-1") {
  const { container } = render(
    <ActivityCard
      activity={activityOf(overrides)}
      timezone="America/Sao_Paulo"
      supabaseId={supabaseId}
      footer={<button type="button">Reagir</button>}
    />
  )
  const card = container.querySelector<HTMLElement>("[data-activity-card]")!
  const parts = [...card.children].map((part) => (part as HTMLElement).dataset.activityPart ?? "fora do padrão")
  return { card, parts }
}

const part = (card: HTMLElement, name: string) => card.querySelector<HTMLElement>(`[data-activity-part="${name}"]`)

const QUOTE = {
  kind: "plan_quote",
  action: "created",
  quoteName: "Cliente exemplo",
  uf: "SP",
  vidas: 3,
  selecionados: 3,
  minPrice: 1200,
  shareToken: "abc",
}

describe("ActivityCard: a mesma estrutura para qualquer atividade", () => {
  afterEach(() => cleanup())

  for (const type of Object.values(ActivityType)) {
    it(`o tipo ${type} do banco está registrado e segue a ordem padrão`, () => {
      expect(Object.keys(ACTIVITY_KINDS)).toContain(type)
      const { card, parts } = renderCard({ type })
      expect(parts).toEqual(ORDER.filter((name) => parts.includes(name)))
      expect(parts[0]).toBe("header")
      expect(within(part(card, "header")!).getByText(ACTIVITY_KINDS[type].label)).toBeTruthy()
      expect(card.textContent).toContain("Texto da atividade")
    })
  }

  it("um tipo desconhecido usa o padrão de comentário", () => {
    const { card, parts } = renderCard({ type: "tipo_do_futuro" })
    expect(parts).toEqual(["header", "description", "footer"])
    expect(within(part(card, "header")!).getByText("Comentário")).toBeTruthy()
  })

  it("o cabeçalho traz primeiro nome, data curta e tipo, com o nome completo para leitor de tela", () => {
    const { card } = renderCard({})
    const header = part(card, "header")!
    expect(within(header).getByText("Ana")).toBeTruthy()
    expect(within(header).getByText("Ana Maria Souza")).toBeTruthy()
    expect(within(header).getByText("30/12/26 15:20")).toBeTruthy()
    expect(header.firstElementChild?.textContent).toContain("Ana")
    expect(header.lastElementChild?.textContent).toBe("Comentário")
  })

  it("a cotação separa título, conteúdo e link", () => {
    const { card, parts } = renderCard({ payload: QUOTE })
    expect(parts).toEqual(["header", "title", "content", "links", "footer"])
    expect(part(card, "title")!.textContent).toBe("Cotação criada: Cliente exemplo")
    expect([...part(card, "content")!.children].map((item) => item.textContent?.replace(/\s/g, " "))).toEqual([
      "3 vidas",
      "SP",
      "3 planos escolhidos",
      "A partir de R$ 1.200,00",
    ])
    expect(screen.getByRole("link", { name: /Ver cotação do cliente/ }).getAttribute("href")).toBe("/cotacao/abc")
  })

  it("o agendamento mostra a reunião no título e os participantes no conteúdo", () => {
    const { card } = renderCard({
      body: "Agendamento feito por Ana para 02/01.\nParticipantes:\n• x@y.com",
      payload: { kind: "schedule", meetingTitle: "Apresentação", participants: ["x@y.com"] },
    })
    expect(part(card, "title")!.textContent).toBe("Apresentação")
    expect(part(card, "description")!.textContent).toBe("Agendamento feito por Ana para 02/01.")
    expect(part(card, "content")!.textContent).toContain("x@y.com")
  })

  it("a ligação mostra resultado e duração", () => {
    const { card } = renderCard({ type: "call", outcome: "answered", duration: 4 })
    expect(part(card, "title")!.textContent).toBe("Atendeu")
    expect(part(card, "content")!.textContent).toBe("Duração: 4 min")
  })

  it("a etiqueta Urgente usa texto legível, e não o branco do Badge, sobre o fundo claro", () => {
    renderCard({ type: "task", payload: { title: "Cobrar documentos", isUrgent: true } })
    const classes = screen.getByText("Urgente").className.split(" ")
    expect(classes).toContain("text-foreground")
    expect(classes).not.toContain("text-destructive-foreground")
  })

  it("sem conta aberta não oferece o link da conversa", () => {
    renderCard({ type: "whatsapp", payload: { conversationId: "c-1" } }, "")
    expect(screen.queryByRole("link")).toBeNull()
  })

  it("identifica a equipe de suporte e o sistema", () => {
    renderCard({ author: { id: "u-2", fullName: "Joana Silva", email: "joana@corretorstudio.com.br" } })
    expect(screen.getByText("Joana · Equipe de suporte")).toBeTruthy()
    expect(screen.getByText("Joana Silva · Equipe de suporte")).toBeTruthy()
    cleanup()
    renderCard({ author: null })
    expect(screen.getAllByText("Sistema").length).toBeGreaterThan(0)
  })
})
