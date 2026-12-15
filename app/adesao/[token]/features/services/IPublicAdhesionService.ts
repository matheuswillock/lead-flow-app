import type {
  PublicAdhesionCardInput,
  PublicAdhesionDetails,
  PublicAdhesionPayment,
  PublicAdhesionPixInput,
} from "../context/PublicAdhesionTypes"

export interface IPublicAdhesionService {
  getDetails(token: string): Promise<PublicAdhesionDetails>
  /** Usuários e times adicionais escolhidos pelo lead; devolve os detalhes já recalculados. */
  updateExtras(
    token: string,
    extras: { extraUsers: number; extraTeams: number }
  ): Promise<PublicAdhesionDetails>
  /** PIX cobrado pelo provider ativo. */
  createPixCheckout(token: string, input: PublicAdhesionPixInput): Promise<PublicAdhesionPayment>
  /** Cartão do Abacate Pay com o token `ctok_` gerado no navegador pelo abacatepay.js. */
  createCardPayment(token: string, input: PublicAdhesionCardInput): Promise<PublicAdhesionPayment>
  getPaymentStatus(
    token: string,
    options?: { sync?: boolean }
  ): Promise<PublicAdhesionPayment>
}
