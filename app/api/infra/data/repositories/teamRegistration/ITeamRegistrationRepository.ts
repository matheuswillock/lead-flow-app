export interface CreateRegistrationLinkParams {
  token: string
  accountId: string
  teamId: string
  createdByProfileId: string
  expiresAt: Date
}

export interface RegistrationLinkRecord {
  id: string
  token: string
  teamId: string
  expiresAt: Date
  receivedCount: number
}

export interface PublicRegistrationLinkRecord {
  id: string
  accountId: string
  accountName: string
  teamId: string
  expiresAt: Date
  canceledAt: Date | null
}

export interface CreateRegistrationRequestParams {
  linkId: string
  accountId: string
  teamId: string
  fullName: string
  email: string
  phone: string
}

export interface RegistrationRequestRecord {
  id: string
  teamId: string
  fullName: string
  email: string
  phone: string
  createdAt: Date
}

/** Onde um e-mail já aparece. `profileId` nulo: é só um pagamento em aberto. */
export interface EmailUsage {
  email: string
  profileId: string | null
  ownerAccountId: string | null
}

export type RegistrationDecision = "approved" | "rejected"

export interface ReviewRegistrationRequestParams {
  requestId: string
  accountId: string
  decision: RegistrationDecision
  reviewerProfileId: string
}

export interface ITeamRegistrationRepository {
  createLink(params: CreateRegistrationLinkParams): Promise<RegistrationLinkRecord>
  findActiveLinks(accountId: string, now: Date): Promise<RegistrationLinkRecord[]>
  findLinkTeamId(linkId: string, accountId: string): Promise<string | null>
  cancelLink(linkId: string): Promise<void>
  /** Null quando o token não existe ou o time foi excluído. */
  findPublicLink(token: string): Promise<PublicRegistrationLinkRecord | null>
  countPendingRequests(linkId: string): Promise<number>
  /** Um pedido em aberto por e-mail em cada time: reenviar o formulário não duplica. */
  createRequest(params: CreateRegistrationRequestParams): Promise<void>
  findPendingRequests(accountId: string): Promise<RegistrationRequestRecord[]>
  findPendingRequest(requestId: string, accountId: string): Promise<RegistrationRequestRecord | null>
  /** False quando outra pessoa já decidiu este pedido. */
  reviewRequest(params: ReviewRegistrationRequestParams): Promise<boolean>
  /** Devolve o pedido à lista quando a criação do usuário falhou depois da decisão. */
  reopenRequest(requestId: string): Promise<void>
  /** Cadastros e pagamentos em aberto que já usam os e-mails informados. */
  findEmailUsage(emails: string[]): Promise<EmailUsage[]>
}
