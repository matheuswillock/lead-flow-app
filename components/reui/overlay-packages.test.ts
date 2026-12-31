import { describe, expect, it } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Dialog, Sheet, Popover, Select e menus precisam da mesma cópia da camada de sobreposição do Radix.
 * O pacote `radix-ui` traz outra: um popover vindo dele, aberto dentro de um diálogo, não recebe clique nem foco.
 */
const OVERLAY_FILES = [
  "alert-dialog.tsx",
  "context-menu.tsx",
  "dialog.tsx",
  "dropdown-menu.tsx",
  "popover.tsx",
  "select.tsx",
  "sheet.tsx",
]

describe("componentes de sobreposição do RE UI", () => {
  for (const file of OVERLAY_FILES) {
    it(`${file} usa @radix-ui/*, não o pacote radix-ui`, () => {
      const source = readFileSync(join(import.meta.dir, file), "utf8")
      expect(source).toMatch(/from "@radix-ui\/react-/)
      expect(source).not.toMatch(/from "radix-ui"/)
    })
  }
})
