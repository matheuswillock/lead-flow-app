import { describe, expect, test } from "bun:test"
import { toCustomFieldDraft, toCustomFieldInput, validateCustomField } from "./customFieldDraft"

const select = { ...toCustomFieldDraft(), label: "Operadora atual", type: "select" as const }

describe("campo personalizado", () => {
  test("opção nova recebe valor pelo texto e a já gravada mantém o valor ao ser renomeada", () => {
    const draft = {
      ...select,
      options: [
        { value: "amil", label: "Amil Saúde" },
        { value: "", label: "Bradesco Saúde" },
        { value: "", label: "  " },
      ],
    }
    expect(validateCustomField(draft)).toEqual({})
    expect(toCustomFieldInput(draft, false).options).toEqual([
      { value: "amil", label: "Amil Saúde" },
      { value: "bradesco_saude", label: "Bradesco Saúde" },
    ])
  })

  test("a chave só é enviada ao criar", () => {
    expect(toCustomFieldInput(select, true)).toHaveProperty("key", "operadora_atual")
    expect(toCustomFieldInput(select, false)).not.toHaveProperty("key")
  })

  test("exige nome e ao menos uma opção", () => {
    expect(Object.keys(validateCustomField({ ...select, label: " " }))).toEqual(["label", "options"])
  })
})
