import { describe, expect, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"

import Loading from "./loading"

describe("CRM loading", () => {
  test("mostra skeleton enquanto a rota carrega, em vez de tela em branco", () => {
    const html = renderToStaticMarkup(<Loading />)

    expect(html).not.toBe("")
    expect(html).toContain('data-slot="skeleton"')
  })
})
