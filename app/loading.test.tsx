import { renderToStaticMarkup } from "react-dom/server"
import { expect, test } from "bun:test"
import RootLoading from "./loading"

test("shows an accessible loading state while the app route is resolving", () => {
  const markup = renderToStaticMarkup(<RootLoading />)

  expect(markup).toContain('role="status"')
  expect(markup).toContain('aria-busy="true"')
  expect(markup).toContain("Carregando o Corretor Studio")
})
