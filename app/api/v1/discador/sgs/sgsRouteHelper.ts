import { NextResponse } from "next/server"
import { z } from "zod"
import type { Output } from "@/lib/output"

export const sgsPeriodQuerySchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
})

export function parsePeriodParams(searchParams: URLSearchParams) {
  return sgsPeriodQuerySchema.safeParse({
    from: searchParams.get("from") || undefined,
    to: searchParams.get("to") || undefined,
  })
}

export function resolveSgsResponse(output: Output): NextResponse {
  if (output.isValid) {
    return NextResponse.json(output, { status: 200 })
  }
  const message = output.errorMessages[0]?.toLowerCase() ?? ""
  const isForbidden =
    message.includes("apenas gestores") ||
    message.includes("não contratou") ||
    message.includes("não está configurado")
  return NextResponse.json(output, { status: isForbidden ? 403 : 400 })
}
