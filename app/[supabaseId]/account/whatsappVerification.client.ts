import { resolveBethaniaSafeReturnPath } from "@/lib/bethania/safe-return-path"

export function getAccountReturnPath(
  candidate: string | null | undefined,
  supabaseId: string,
): string | null {
  return resolveBethaniaSafeReturnPath(candidate, supabaseId)
}
