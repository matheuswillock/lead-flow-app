import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ProposalContainer } from "./features/container/ProposalContainer"
import { ProposalProvider } from "./features/context/ProposalContext"
import { proposalService } from "./features/services/ProposalService"

/** Proposta privada: só abre com o token do link, fora de buscadores e do sitemap. */
export const metadata: Metadata = {
  title: "Proposta comercial · Corretor Studio",
  description: "Proposta comercial exclusiva do Corretor Studio.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
}

export default async function ProposalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const proposal = proposalService.findByToken(token)
  if (!proposal) notFound()

  return (
    <ProposalProvider proposal={proposal}>
      <ProposalContainer />
    </ProposalProvider>
  )
}
