import { afterEach, describe, expect, mock, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"
import type { StudioEmailHost } from "./studio-email-host"

let accountState: "allowed" | "read_only" | undefined
mock.module("@/app/context/TeamContext", () => ({
  useOptionalTeamContext: () => (accountState ? { accountAccessDecision: { state: accountState } } : undefined),
}))

const { useStudioEmailRuntime } = await import("./use-studio-email-runtime")

function ReadOnlyProbe({ host }: { host?: StudioEmailHost }) {
  return <span>{String(useStudioEmailRuntime(host).readOnly)}</span>
}

const hostWith = (readOnly?: boolean) => ({ flags: { readOnly } }) as unknown as StudioEmailHost

afterEach(() => {
  accountState = undefined
})

describe("useStudioEmailRuntime.readOnly", () => {
  test("conta em somente leitura deixa o e-mail somente leitura", () => {
    accountState = "read_only"

    expect(renderToStaticMarkup(<ReadOnlyProbe />)).toContain("true")
  })

  test("conta com acesso pleno ou sem contexto de time mantém o e-mail editável", () => {
    accountState = "allowed"
    expect(renderToStaticMarkup(<ReadOnlyProbe />)).toContain("false")

    accountState = undefined
    expect(renderToStaticMarkup(<ReadOnlyProbe />)).toContain("false")
  })

  test("com host (backoffice) vale só a flag do host, não a cobrança da conta de quem opera", () => {
    accountState = "read_only"
    expect(renderToStaticMarkup(<ReadOnlyProbe host={hostWith(false)} />)).toContain("false")

    accountState = "allowed"
    expect(renderToStaticMarkup(<ReadOnlyProbe host={hostWith(true)} />)).toContain("true")
  })
})
