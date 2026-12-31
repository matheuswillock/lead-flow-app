import { z } from "zod"
import type { DialerAgentProxyRequest } from "./contracts"

const agentLoginBodySchema = z.object({
  campaign: z.number().int().positive(),
  mode: z.enum(["dialer", "manual"]).optional(),
})

const manualCallDialBodySchema = z.object({
  phone: z.string().regex(/^\d{8,15}$/, "Telefone inválido para discagem"),
  schedule_id: z.number().int().positive().optional(),
})

const qualifyBodySchema = z.object({
  qualification: z.number().int().positive(),
  note: z.string().max(1000).optional(),
  schedule_at: z.string().max(64).optional(),
})

const workBreakBodySchema = z.object({
  work_break_interval_id: z.number().int().positive(),
})

type AllowlistRule = {
  readonly method: DialerAgentProxyRequest["method"]
  readonly pattern: RegExp
  readonly bodySchema?: z.ZodType<Record<string, unknown>>
}

const PROXY_ALLOWLIST: readonly AllowlistRule[] = [
  { method: "GET", pattern: /^agent\/campaigns$/ },
  { method: "GET", pattern: /^agent\/loggedCampaign$/ },
  { method: "POST", pattern: /^agent\/login$/, bodySchema: agentLoginBodySchema },
  { method: "POST", pattern: /^agent\/logout$/ },
  { method: "POST", pattern: /^agent\/manual_call\/enter$/ },
  { method: "POST", pattern: /^agent\/manual_call\/exit$/ },
  {
    method: "POST",
    pattern: /^agent\/manual_call\/dial$/,
    bodySchema: manualCallDialBodySchema,
  },
  { method: "POST", pattern: /^agent\/call\/[a-zA-Z0-9_-]{1,80}\/hangup$/ },
  {
    method: "POST",
    pattern: /^agent\/call\/[a-zA-Z0-9_-]{1,80}\/qualify$/,
    bodySchema: qualifyBodySchema,
  },
  {
    method: "POST",
    pattern: /^agent\/manual_call\/[a-zA-Z0-9_-]{1,80}\/qualify$/,
    bodySchema: qualifyBodySchema,
  },
  { method: "GET", pattern: /^agent\/work_break_intervals$/ },
  { method: "POST", pattern: /^agent\/work_break$/, bodySchema: workBreakBodySchema },
  { method: "POST", pattern: /^agent\/work_break\/\d+\/enter$/ },
  { method: "POST", pattern: /^agent\/work_break\/exit$/ },
  { method: "GET", pattern: /^agent\/schedules$/ },
  { method: "GET", pattern: /^agent\/calls$/ },
]

export type ValidatedProxyActionResult =
  | { readonly ok: true; readonly request: DialerAgentProxyRequest }
  | { readonly ok: false; readonly error: string }

function normalizeProxyPath(rawPath: string): string | null {
  const trimmed = rawPath.trim()
  if (!trimmed) return null
  if (trimmed.includes("://") || trimmed.includes("?") || trimmed.includes("#")) return null
  if (trimmed.includes("..") || trimmed.includes("\\")) return null
  const normalized = trimmed.replace(/^\/+/, "")
  if (!normalized || normalized.endsWith("/")) return null
  return normalized
}

export function validateDialerProxyRequest(
  input: DialerAgentProxyRequest,
): ValidatedProxyActionResult {
  const normalizedPath = normalizeProxyPath(input.path)
  if (!normalizedPath) {
    return { ok: false, error: "Caminho de operação da discadora inválido" }
  }

  const rule = PROXY_ALLOWLIST.find(
    (entry) => entry.method === input.method && entry.pattern.test(normalizedPath),
  )
  if (!rule) {
    return { ok: false, error: "Operação não permitida para o operador da discadora" }
  }

  if (rule.bodySchema) {
    const parsed = rule.bodySchema.safeParse(input.body ?? {})
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Dados inválidos para a operação da discadora",
      }
    }
    return {
      ok: true,
      request: {
        method: input.method,
        path: normalizedPath,
        body: parsed.data,
        query: input.query,
      },
    }
  }

  return {
    ok: true,
    request: {
      method: input.method,
      path: normalizedPath,
      body: input.body,
      query: input.query,
    },
  }
}
