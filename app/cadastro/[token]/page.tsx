import type { Metadata } from "next"
import { TeamRegistrationContainer } from "./features/container/TeamRegistrationContainer"
import { TeamRegistrationProvider } from "./features/context/TeamRegistrationContext"

export const metadata: Metadata = {
  title: "Cadastro da equipe · Corretor Studio",
  robots: { index: false, follow: false },
  // O endereço é o próprio segredo do link: não pode vazar para os sites que a pessoa abrir daqui.
  referrer: "no-referrer",
}

/** O funcionário preenche os próprios dados pelo link enviado pelo gestor. Sem login. */
export default async function TeamRegistrationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return (
    <TeamRegistrationProvider token={token}>
      <TeamRegistrationContainer />
    </TeamRegistrationProvider>
  )
}
