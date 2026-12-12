/**
 * Iniciais para o fallback de avatares: as das duas primeiras palavras do nome (no máximo
 * 2 letras), para caber no avatar pequeno e bater com o resto do app. Sem nome, `fallback`.
 */
export function getInitials(name: string | null | undefined, fallback = "LF"): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return fallback
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}
