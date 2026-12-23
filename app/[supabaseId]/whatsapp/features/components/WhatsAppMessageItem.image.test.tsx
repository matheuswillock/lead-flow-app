import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "bun:test"
import type { WhatsAppMessage } from "../context/WhatsAppStudioTypes"
import { WhatsAppMessageItem } from "./WhatsAppMessageItem"

afterEach(() => {
  cleanup()
})

const imageMessage = {
  id: "msg-1",
  direction: "inbound",
  type: "image",
  content: null,
  mediaUrl: "https://media.d-api.cloud/v1/foto.jpg",
  mediaMimeType: "image/jpeg",
  mediaFileName: "foto-do-release.jpg",
  status: "delivered",
  timestamp: "2026-12-18T17:04:00.000Z",
  editedAt: null,
  deletedAt: null,
  sentBy: null,
  quoted: null,
} as unknown as WhatsAppMessage

const handlers = {} as Parameters<typeof WhatsAppMessageItem>[0]["handlers"]

function renderImage() {
  return render(
    <WhatsAppMessageItem
      message={imageMessage}
      contactName="Matheus"
      contactAvatarUrl={null}
      contactPhone="5511983709790"
      canEdit={false}
      showContactAvatar
      handlers={handlers}
    />,
  )
}

describe("WhatsAppMessageItem imagem", () => {
  it("nomeia a imagem pelo arquivo e abre a prévia ao clicar nela", () => {
    renderImage()

    expect(screen.queryByText("Arquivo de image")).toBeNull()
    expect(screen.getAllByText("foto-do-release.jpg").length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole("button", { name: "Ver imagem foto-do-release.jpg" }))

    const preview = document.querySelector('[role="dialog"] img') as HTMLImageElement | null
    expect(preview).not.toBeNull()
    expect(preview?.getAttribute("src")).toBe("https://media.d-api.cloud/v1/foto.jpg")
  })
})
