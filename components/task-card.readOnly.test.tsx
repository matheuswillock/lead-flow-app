import { afterEach, describe, expect, mock, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"

let readOnly = false
mock.module("@/app/[supabaseId]/components/useIsReadOnlyAccess", () => ({
  useIsReadOnlyAccess: () => readOnly,
}))

const { TaskCard } = await import("./task-card")

const person = { id: "p1", fullName: "Ana", email: "ana@example.com", profileIconUrl: null }
const task = {
  id: "t1",
  leadId: "l1",
  title: "Ligar para o cliente",
  taskType: "call" as const,
  body: "Retornar proposta",
  isUrgent: false,
  startAt: null,
  endAt: null,
  createdBy: "p1",
  createdAt: "2026-11-01T10:00:00.000Z",
  creator: person,
  lead: { id: "l1", name: "Lead Teste", leadCode: "L1", teamId: "team-1" },
  assignees: [
    { id: "a1", taskId: "t1", profileId: "p1", status: "PENDING" as const, googleSynced: false, googleEventId: null, profile: person },
  ],
}

const card = (
  <TaskCard
    task={task}
    currentProfileId="p1"
    supabaseId="user-1"
    activeTeamId="team-1"
    tz="America/Sao_Paulo"
    onEdit={() => {}}
  />
)

afterEach(() => {
  readOnly = false
})

describe("TaskCard em somente leitura", () => {
  test("com acesso pleno editar, cancelar e concluir ficam sem proteção", () => {
    const markup = renderToStaticMarkup(card)

    expect(markup).toContain("Editar tarefa")
    expect(markup).not.toContain('data-testid="read-only-action-guard"')
  })

  test("em somente leitura editar, cancelar e concluir ficam desabilitados com explicação", () => {
    readOnly = true
    const markup = renderToStaticMarkup(card)

    expect(markup.match(/data-testid="read-only-action-guard"/g)).toHaveLength(3)
    expect(markup).toContain("Ligar para o cliente")
  })
})
