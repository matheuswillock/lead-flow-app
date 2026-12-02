import type { CommercialProposal } from "../context/ProposalTypes"

/**
 * Propostas privadas. O token é o único controle de acesso: quem tem o link vê a página.
 * Importado só pela rota (Server Component), para que um token nunca chegue ao bundle de outra proposta.
 */
export const PROPOSALS: readonly CommercialProposal[] = [
  {
    token: "jJ8QE3npYVNdYM7fX5KNPz",
    recipients: ["Gabriel Mendes", "Bruno Munaro"],
    termMonths: 3,
    maxInstallments: 6,
    deliverables: [
      {
        title: "E-mail marketing",
        volume: "2 mil e-mails por dia",
        description: "Campanhas diárias para empresas PME de porte 1 e 2.",
        estimate: "2 a 4 leads qualificados por dia útil",
        totalCents: 360_000,
      },
      {
        title: "Posição de SDR",
        volume: "1 posição de atendimento",
        description: "Um SDR dedicado aborda, qualifica e agenda.",
        estimate: "3 a 5 reuniões agendadas por semana",
        totalCents: 600_000,
      },
    ],
    inclusions: ["Acesso ao Corretor Studio"],
    whatsapp: {
      phone: "11939534668",
      message:
        "Olá! Quero fazer parte do Corretor Studio. Vim pela proposta de Gabriel Mendes e Bruno Munaro.",
    },
  },
]
