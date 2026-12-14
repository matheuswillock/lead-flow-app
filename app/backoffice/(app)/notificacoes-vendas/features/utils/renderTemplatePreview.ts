import type { BackofficeEventNotifierVariableDto } from "../context/BackofficeEventNotifierTypes"

function escapeJsonStringContent(value: string): string {
  const serialized = JSON.stringify(value)
  return serialized.slice(1, -1)
}

export function renderTemplatePreview(
  template: string,
  variables: BackofficeEventNotifierVariableDto[]
): { ok: true; formatted: string } | { ok: false; error: string } {
  const trimmed = template.trim()
  if (!trimmed) {
    return { ok: false, error: "O corpo da mensagem não pode ficar vazio" }
  }

  const map = new Map(variables.map((v) => [v.key, v.example]))
  const interpolated = trimmed.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const example = map.get(key)
    if (example === undefined) return match
    return escapeJsonStringContent(example)
  })

  try {
    const parsed: unknown = JSON.parse(interpolated)
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "O corpo da mensagem deve ser um objeto JSON válido" }
    }
    return { ok: true, formatted: JSON.stringify(parsed, null, 2) }
  } catch {
    return { ok: false, error: "JSON inválido: verifique aspas, vírgulas e chaves" }
  }
}
