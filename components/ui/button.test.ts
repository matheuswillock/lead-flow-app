import { describe, expect, test } from "bun:test"

import { buttonVariants } from "./button"

// DESIGN.md fixa 44x44 como alvo mínimo de toque. Abaixo de `lg` o Button segue a
// mesma convenção de select/calendar/date-time-picker (`max-lg:*-11`); no desktop
// a densidade do CRM é mantida (h-9 = 36px, acima do mínimo de 24px do WCAG 2.5.8).
describe("buttonVariants — alvo de toque", () => {
  test("amplia default, lg e icon para 44px abaixo de lg, sem mudar o desktop", () => {
    expect(buttonVariants({ size: "default" })).toContain("h-9 max-lg:h-11")
    expect(buttonVariants({ size: "lg" })).toContain("h-10 max-lg:h-11")
    expect(buttonVariants({ size: "icon" })).toContain("size-9 max-lg:size-11")
  })

  test("mantém `sm` como variante compacta", () => {
    expect(buttonVariants({ size: "sm" })).toContain("h-8")
    expect(buttonVariants({ size: "sm" })).not.toContain("max-lg:")
  })
})
