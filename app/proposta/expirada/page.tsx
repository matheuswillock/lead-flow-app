import type { Metadata } from "next"
import { ExpiredProposalContainer } from "./features/container/ExpiredProposalContainer"
import { ExpiredProposalProvider } from "./features/context/ExpiredProposalContext"
import { expiredProposalService } from "./features/services/ExpiredProposalService"

export const metadata: Metadata = {
  title: "Proposta expirada · Corretor Studio",
  description: "Esta proposta comercial expirou. Fale com nossa equipe no WhatsApp.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
}

export default async function ExpiredProposalPage({
  searchParams,
}: {
  searchParams: Promise<{ wa?: string }>
}) {
  const { wa } = await searchParams
  const whatsappUrl = expiredProposalService.resolveSafeWhatsAppUrl(wa)

  return (
    <ExpiredProposalProvider whatsappUrl={whatsappUrl}>
      <ExpiredProposalContainer />
    </ExpiredProposalProvider>
  )
}
