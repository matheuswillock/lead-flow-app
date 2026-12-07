import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, mock } from "bun:test"
import Toaster, { toast } from "./index"

afterEach(() => {
  toast.close()
  cleanup()
  mock.restore()
})

describe("SmoothUI Toaster & toast", () => {
  it("renders error and success toasts via imperative helpers", async () => {
    render(
      <Toaster position="top-center">
        <div>app</div>
      </Toaster>
    )

    toast.error("Falha ao verificar número")
    expect(await screen.findByText("Falha ao verificar número")).toBeTruthy()
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.queryByRole("alert")).toBeNull()

    toast.success("Código enviado")
    expect(await screen.findByText("Código enviado")).toBeTruthy()
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.queryByRole("heading")).toBeNull()
    expect(screen.getAllByRole("status").every((el) => el.getAttribute("aria-labelledby") === null)).toBe(true)
  })

  it("supports toast.loading updated by id and action button", async () => {
    const onAction = mock(() => {})

    render(
      <Toaster>
        <div>app</div>
      </Toaster>
    )

    const id = toast.loading("Processando...")
    expect(await screen.findByText("Processando...")).toBeTruthy()

    toast.success("Concluído", {
      id,
      action: {
        label: "Desfazer",
        onClick: onAction,
      },
    })

    expect(await screen.findByText("Concluído")).toBeTruthy()
    const actionBtn = await screen.findByRole("button", { name: "Desfazer" })
    fireEvent.click(actionBtn)
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it("supports toast.promise for loading and resolved states", async () => {
    render(
      <Toaster>
        <div>app</div>
      </Toaster>
    )

    let resolvePromise!: (value: string) => void
    const pending = new Promise<string>((resolve) => {
      resolvePromise = resolve
    })

    const promise = toast.promise(pending, {
      loading: "Salvando...",
      success: (val) => `Salvo: ${val}`,
      error: "Erro ao salvar",
    })

    expect(await screen.findByText("Salvando...")).toBeTruthy()
    resolvePromise("ok")
    await promise

    await waitFor(async () => {
      expect(await screen.findByText("Salvo: ok")).toBeTruthy()
    })
  })
})
