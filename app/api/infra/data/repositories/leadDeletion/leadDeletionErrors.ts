const UNIQUE_VIOLATION_SQLSTATE = "23505"
const PRISMA_UNIQUE_CODE = "P2002"

type ErrorShape = { code?: unknown; meta?: { code?: unknown; message?: unknown }; message?: unknown }

function asErrorShape(error: unknown): ErrorShape | null {
  return typeof error === "object" && error !== null ? (error as ErrorShape) : null
}

/** Violação única, vinda do Prisma (P2002) ou de SQL puro (SQLSTATE 23505 em meta.code). */
export function isUniqueViolation(error: unknown): boolean {
  const shape = asErrorShape(error)
  if (!shape) return false
  return shape.code === PRISMA_UNIQUE_CODE || shape.meta?.code === UNIQUE_VIOLATION_SQLSTATE
}

/** Qual índice único bateu: o nome do índice da migration D41 traz "email" ou "cnpj". */
export function uniqueViolationField(error: unknown): "email" | "cnpj" {
  const shape = asErrorShape(error)
  const text = `${String(shape?.meta?.message ?? "")} ${String(shape?.message ?? "")}`
  return /cnpj/i.test(text) ? "cnpj" : "email"
}

/** Código técnico do erro para log e para o relatório de purga. Nunca a mensagem (pode trazer dados). */
export function safeErrorCode(error: unknown): string {
  const shape = asErrorShape(error)
  if (typeof shape?.meta?.code === "string") return `SQLSTATE ${shape.meta.code}`
  if (typeof shape?.code === "string") return shape.code
  return "ERRO_NAO_CLASSIFICADO"
}
