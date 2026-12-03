import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { backofficeProposalUseCase } from "@/app/api/useCases/backofficeProposal/BackofficeProposalUseCase"
import { ProposalContainer } from "./features/container/ProposalContainer"
import { ProposalProvider } from "./features/context/ProposalContext"

/** Proposta privada: só abre com o token/código do link, fora de buscadores e do sitemap. */
export const metadata: Metadata = {
  title: "Proposta comercial · Corretor Studio",
  description: "Proposta comercial exclusiva do Corretor Studio.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
}

export default async function ProposalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const resolved = await backofficeProposalUseCase.resolvePublicProposal(token)
  if (!resolved) notFound()

  if (resolved.status === "expired") {
    redirect(`/proposta/expirada?wa=${encodeURIComponent(resolved.whatsappUrl)}`)
  }

  return (
    <ProposalProvider
      proposal={{
        ...resolved.proposal,
        expiresAt: resolved.expiresAt,
        productName: resolved.isLegacy ? null : resolved.productName,
      }}
    >
      <ProposalContainer />
    </ProposalProvider>
  )
}
