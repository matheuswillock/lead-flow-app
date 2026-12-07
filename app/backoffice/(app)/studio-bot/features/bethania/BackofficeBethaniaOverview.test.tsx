import { afterEach, describe, expect, it } from "bun:test"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { BackofficeBethaniaProvider } from "./BackofficeBethaniaContext"
import { BackofficeBethaniaOverview } from "./BackofficeBethaniaOverview"
import type { BackofficeBethaniaServiceContract } from "./BackofficeBethaniaTypes"

const event = {
  eventType: "schedule.created_or_rescheduled",
  description: "Agendamento criado ou reagendado",
  paused: false,
}

function fakeService(hasSigningSecret = false): BackofficeBethaniaServiceContract & { calls: unknown[] } {
  const calls: unknown[] = []
  return {
    calls,
    getOverview: async () => ({
      paused: false,
      events: [event],
      sender: { configured: true, health: "healthy", webhookUrl: "https://sender.example.com/", hasSigningSecret },
    }),
    setSenderUrl: async (webhookUrl) => { calls.push({ senderUrl: webhookUrl }) },
    generateSenderSecret: async (confirmRotation = false) => {
      calls.push(confirmRotation ? { generateSecret: true, confirmRotation } : { generateSecret: true })
      return "generated-hmac-secret-hex"
    },
    verifySenderHealth: async () => {
      calls.push({ verifySender: true })
      return {
        ok: true,
        httpsValid: true,
        healthOk: true,
        health: "healthy",
        webhookUrl: "https://sender.example.com/",
        message: 'HTTPS válido e /healthz respondeu {"status":"ok"}.',
      }
    },
    setPause: async (input) => { calls.push(input) },
    listLogs: async (input) => {
      calls.push(input)
      return {
        logs: [{ id: "log-1", eventType: event.eventType, status: "failed", errorCode: "HTTP_503", createdAt: "2026-11-23T12:00:00.000Z", attempts: 2 }],
        page: 1,
        pageSize: 25,
        total: 1,
      }
    },
  }
}

afterEach(cleanup)

describe("BackofficeBethaniaOverview", () => {
  it("exibe estado, saúde, URL não exposta, controles de evento e logs filtrados", async () => {
    const service = fakeService()
    render(<BackofficeBethaniaProvider service={service}><BackofficeBethaniaOverview /></BackofficeBethaniaProvider>)

    expect(await screen.findByText("Bethânia está ativa")).toBeDefined()
    expect(screen.getByText("Endpoint acessível")).toBeDefined()
    expect(screen.getByRole("textbox", { name: "URL do webhook" })).toHaveProperty("value", "https://sender.example.com/")
    expect(screen.getAllByText(event.description).length).toBeGreaterThan(0)
    expect(await screen.findByText(/HTTP_503/)).toBeDefined()

    fireEvent.click(screen.getByRole("switch", { name: "Pausar agendamento criado ou reagendado" }))
    await waitFor(() => expect(service.calls).toContainEqual({ scope: "event", eventType: event.eventType, paused: true }))
    expect(service.calls).toContainEqual({ eventType: event.eventType, page: 1, pageSize: 25 })
  })

  it("paginates the event log with the API page size", async () => {
    const service = fakeService()
    service.listLogs = async (input) => {
      service.calls.push(input)
      return {
        logs: [{ id: `log-${input.page}`, eventType: event.eventType, status: "sent", errorCode: null, createdAt: "2026-11-23T12:00:00.000Z", attempts: 1 }],
        page: input.page,
        pageSize: input.pageSize,
        total: 26,
      }
    }
    render(<BackofficeBethaniaProvider service={service}><BackofficeBethaniaOverview /></BackofficeBethaniaProvider>)
    const nextButton = await screen.findByRole("button", { name: "Próxima página" }, { timeout: 5000 })
    await waitFor(() => expect(nextButton.hasAttribute("disabled")).toBe(false), { timeout: 5000 })
    fireEvent.click(nextButton)
    await waitFor(() => expect(service.calls).toContainEqual({ eventType: event.eventType, page: 2, pageSize: 25 }), { timeout: 5000 })
  })

  it("allows saving an editable, non-secret webhook URL", async () => {
    const service = fakeService()
    render(<BackofficeBethaniaProvider service={service}><BackofficeBethaniaOverview /></BackofficeBethaniaProvider>)
    const urlInput = await screen.findByRole("textbox", { name: "URL do webhook" })
    fireEvent.change(urlInput, { target: { value: "https://new-sender.example.com" } })
    fireEvent.click(screen.getByRole("button", { name: "Salvar URL" }))
    await waitFor(() => expect(service.calls).toContainEqual({ senderUrl: "https://new-sender.example.com" }))
  })

  it("preserves navigation links to the existing Studio Bot screens", async () => {
    const service = fakeService()
    render(<BackofficeBethaniaProvider service={service}><BackofficeBethaniaOverview /></BackofficeBethaniaProvider>)

    const nav = await screen.findByRole("navigation", { name: "Navegação do Studio Bot" })
    expect(nav).toBeDefined()
    for (const [name, href] of [
      ["Gerenciar canal", "/backoffice/studio-bot/canal"],
      ["Ver vinculações", "/backoffice/studio-bot/vinculacoes"],
      ["Abrir inbox", "/backoffice/studio-bot/conversas"],
      ["Auditoria de verificações", "/backoffice/studio-bot/verificacoes"],
      ["Ops / Host", "/backoffice/studio-bot/ops"],
      ["IA", "/backoffice/studio-bot/ia"],
    ]) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(href)
    }
  })

  it("generates and displays the one-time HMAC signing secret in backoffice", async () => {
    const service = fakeService()
    render(<BackofficeBethaniaProvider service={service}><BackofficeBethaniaOverview /></BackofficeBethaniaProvider>)

    fireEvent.click(await screen.findByRole("button", { name: "Gerar chave HMAC" }))
    expect(await screen.findByText("generated-hmac-secret-hex")).toBeDefined()
    expect(screen.getByText("Chave HMAC configurada")).toBeDefined()
    expect(service.calls).toContainEqual({ generateSecret: true })
  })

  it("requires explicit confirmation before rotating the active HMAC key", async () => {
    const service = fakeService(true)
    render(<BackofficeBethaniaProvider service={service}><BackofficeBethaniaOverview /></BackofficeBethaniaProvider>)
    const button = await screen.findByRole("button", { name: "Regenerar chave HMAC" })
    fireEvent.click(button)

    const dialog = await screen.findByRole("alertdialog")
    expect(dialog.textContent).toContain("invalidada imediatamente")
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(service.calls).not.toContainEqual({ generateSecret: true, confirmRotation: true })

    fireEvent.click(button)
    fireEvent.click(await screen.findByRole("button", { name: "Invalidar e gerar nova chave" }))
    await waitFor(() => expect(service.calls).toContainEqual({ generateSecret: true, confirmRotation: true }))
  })

  it("tests HTTPS and /healthz availability on demand", async () => {
    const service = fakeService()
    render(<BackofficeBethaniaProvider service={service}><BackofficeBethaniaOverview /></BackofficeBethaniaProvider>)

    fireEvent.click(await screen.findByRole("button", { name: "Testar HTTPS + /healthz" }))
    await waitFor(() => expect(service.calls).toContainEqual({ verifySender: true }))
    expect(screen.getByText("Endpoint acessível")).toBeDefined()
  })
})
