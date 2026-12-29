/** Links dos comprovantes da baixa externa; numerados só quando há mais de um. */
export function PaymentProofLinks({ proofUrls }: { proofUrls: readonly string[] }) {
  if (proofUrls.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {proofUrls.map((url, index) => (
        <li key={url}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center text-primary underline-offset-4 hover:underline max-lg:min-h-11"
          >
            {proofUrls.length > 1 ? `Abrir comprovante ${index + 1}` : "Abrir comprovante"}
          </a>
        </li>
      ))}
    </ul>
  )
}
