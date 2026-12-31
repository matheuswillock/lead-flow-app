import type { ReactNode } from "react"

/** Destaca as menções (@nome) no texto. */
export function renderActivityMentions(text: string, mentionRegex: RegExp | null): ReactNode {
  if (!mentionRegex) return text
  const parts: ReactNode[] = []
  let lastIndex = 0
  for (const match of text.matchAll(new RegExp(mentionRegex.source, mentionRegex.flags))) {
    const index = match.index ?? 0
    if (index > lastIndex) parts.push(text.slice(lastIndex, index))
    parts.push(
      <span key={`${index}-${match[0]}`} className="font-medium text-primary">
        {match[0]}
      </span>
    )
    lastIndex = index + match[0].length
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex))
  return parts
}
