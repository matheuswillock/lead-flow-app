import { randomUUID } from "crypto"
import type { Prisma } from "@prisma/client"
import { removedProfileEmailFor } from "@/lib/account/removed-profile-email"

/**
 * Cascata de exclusão lógica de time e perfil, compartilhada por backoffice e conta própria.
 *
 * Quem chama abre a transação e grava o autor com `setLeadAuditContext` ANTES desta função: aqui
 * há escrita em lead e a auditoria precisa saber quem mudou. Nada é apagado fisicamente; leads
 * vão para a lixeira (trigger preenche purgeAfter) e o perfil fica como tombstone.
 */

export type SoftDeletedProfile = {
  id: string
  email: string
  fullName: string | null
  isMaster: boolean
  teamIds: string[]
}

type ActorInput = { actorProfileId: string | null; now: Date }

/**
 * Transação da cascata: a auditoria por lead (trigger) faz um time grande passar do timeout padrão de
 * 5 s do Prisma. 30 s de execução e 10 s de espera para entrar na transação.
 */
export const TEAM_CASCADE_TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 } as const

/**
 * Times e seus leads vão para a lixeira; as vinculações de membro saem junto e os canais do time são
 * desligados na mesma transação (ver deactivateTeamChannelsTx).
 */
export async function softDeleteTeamsTx(
  tx: Prisma.TransactionClient,
  input: ActorInput & { teamIds: string[] },
): Promise<void> {
  if (input.teamIds.length === 0) return
  const data = { deletedAt: input.now, deletedByProfileId: input.actorProfileId }

  await tx.lead.updateMany({ where: { teamId: { in: input.teamIds }, deletedAt: null }, data })
  await tx.teamMember.deleteMany({ where: { teamId: { in: input.teamIds } } })
  await tx.team.updateMany({ where: { id: { in: input.teamIds }, deletedAt: null }, data })
  await deactivateTeamChannelsTx(tx, input.teamIds, input.now)
}

/**
 * Nada do time continua agindo depois da exclusão. Relações de Team que não guardam lead:
 * - chaves únicas e configs (domínios, pixel, webhook de estúdio, OAuth/MCP, ativações de API, webhooks
 *   e sua fila) são apagadas, como a cascata antiga fazia. Nenhuma delas tem FK para conversa, mensagem
 *   ou lead.
 * - conexão de WhatsApp tem conversas e mensagens em cascata: fica desligada, com os tokens trocados
 *   por valores que nunca casam com um webhook real.
 * - formulários, landings, automações, campanhas e importações pendentes usam o estado que já existe
 *   em cada enum (arquivado, desligado, cancelado, falhou).
 * Campos personalizados, tags, atividades, anexos, agenda e carteira do lead não são tocados.
 */
async function deactivateTeamChannelsTx(
  tx: Prisma.TransactionClient,
  teamIds: string[],
  now: Date,
): Promise<void> {
  const inTeams = { in: teamIds }

  await tx.teamFormDomain.deleteMany({ where: { teamId: inTeams } })
  await tx.teamStudioDomain.deleteMany({ where: { teamId: inTeams } })
  await tx.teamLandingDomain.deleteMany({ where: { teamId: inTeams } })
  await tx.teamStudioWebhookConfig.deleteMany({ where: { teamId: inTeams } })
  await tx.teamRadarPixelConfig.deleteMany({ where: { teamId: inTeams } })
  await tx.teamWebhook.deleteMany({ where: { teamId: inTeams } })
  await tx.teamMcpOAuthGrant.deleteMany({ where: { teamId: inTeams } })
  await tx.mcpOAuthAuthorizationCode.deleteMany({ where: { teamId: inTeams } })
  await tx.teamApiResourceActivation.deleteMany({ where: { teamId: inTeams } })
  await tx.emailTeamSender.deleteMany({ where: { teamId: inTeams } })
  // Convite pendente criaria um operador em time excluído quando o pagamento confirmasse.
  await tx.pendingOperator.deleteMany({ where: { teamId: inTeams } })
  // Assinatura ativa seria renovada todo mês pelo cron reset-credits.
  await tx.emailCreditSubscription.updateMany({
    where: { teamId: inTeams, status: { not: "canceled" } },
    data: { status: "canceled", canceledAt: now },
  })

  const connections = await tx.teamWhatsAppConnection.findMany({ where: { teamId: inTeams }, select: { id: true } })
  for (const connection of connections) {
    await tx.teamWhatsAppConnection.update({
      where: { id: connection.id },
      data: {
        isEnabled: false,
        status: "disconnected",
        disconnectedReason: "time_excluido",
        qrCode: null,
        qrCodeImage: null,
        sessionId: `removido-${connection.id}`,
        webhookToken: `removido-${connection.id}-${randomUUID()}`,
      },
    })
  }

  await tx.publicForm.updateMany({ where: { teamId: inTeams, status: { not: "archived" } }, data: { status: "archived" } })
  await tx.landingPage.updateMany({ where: { teamId: inTeams, status: { not: "archived" } }, data: { status: "archived" } })
  await tx.teamAutomationRule.updateMany({ where: { teamId: inTeams, isEnabled: true }, data: { isEnabled: false } })
  await tx.emailCampaign.updateMany({
    where: { teamId: inTeams, status: { in: ["scheduled", "sending"] } },
    data: { status: "canceled" },
  })
  await tx.emailImportJob.updateMany({
    where: { teamId: inTeams, status: { in: ["pending", "processing"] } },
    data: { status: "failed" },
  })
}

/**
 * Conta excluída pelo próprio usuário: zera o que identifica a pessoa e as credenciais, mantendo id,
 * nome (autoria) e os vínculos de cobrança e fiscal. Só mexe em perfil e nas conexões Google que ele
 * possui e que nenhum outro perfil nem usuário do backoffice usa.
 */
export async function clearAccountPersonalDataTx(tx: Prisma.TransactionClient, profileId: string): Promise<void> {
  await tx.profile.update({
    where: { id: profileId },
    data: {
      phone: null,
      phoneCountry: null,
      whatsappPhoneVerifiedAt: null,
      cpfCnpj: null,
      postalCode: null,
      address: null,
      addressNumber: null,
      neighborhood: null,
      complement: null,
      city: null,
      state: null,
      profileIconId: null,
      profileIconUrl: null,
      activeTeamId: null,
      googleConnectionId: null,
    },
  })
  await tx.profileWebPushSubscription.deleteMany({ where: { profileId } })
  await tx.googleOAuthConnection.updateMany({
    where: { ownerProfileId: profileId, profiles: { none: {} }, backofficeUsers: { none: {} } },
    data: { accessToken: null, refreshToken: null, tokenExpiresAt: null, lastRefreshError: null },
  })
}

/** Exclui um time ativo. Devolve nome e master para a auditoria de quem chamou, ou null se não existe. */
export async function softDeleteTeamTx(
  tx: Prisma.TransactionClient,
  input: ActorInput & { teamId: string },
): Promise<{ name: string; masterId: string } | null> {
  const team = await tx.team.findFirst({
    where: { id: input.teamId, deletedAt: null },
    select: { id: true, name: true, masterId: true },
  })
  if (!team) return null

  await softDeleteTeamsTx(tx, { teamIds: [team.id], actorProfileId: input.actorProfileId, now: input.now })
  return { name: team.name, masterId: team.masterId }
}

/**
 * Leads atribuídos ao perfil continuam ATIVOS, sem responsável. Leads da carteira mantêm o closer
 * (histórico do cliente); os demais perdem o closer.
 */
export async function releaseLeadResponsibilitiesTx(
  tx: Prisma.TransactionClient,
  profileId: string,
): Promise<void> {
  await tx.lead.updateMany({
    where: { assignedTo: profileId, deletedAt: null },
    data: { assignedTo: null },
  })
  await tx.lead.updateMany({
    where: { closerId: profileId, deletedAt: null, portfolio: { is: null } },
    data: { closerId: null },
  })
}

/**
 * Remove um perfil logicamente. Master: times e leads (de time ou com ele como managerId) vão para a
 * lixeira. Operador ou manager: só sai dos times e libera seus leads. Em ambos, o e-mail vira tombstone
 * para permitir nova adesão.
 */
export async function softDeleteProfileTx(
  tx: Prisma.TransactionClient,
  input: ActorInput & { profileId: string },
): Promise<SoftDeletedProfile> {
  const profile = await tx.profile.findFirst({
    where: { id: input.profileId, deletedAt: null },
    select: { id: true, isMaster: true, email: true, fullName: true },
  })
  if (!profile) {
    throw new Error("Membro não encontrado ou já excluído")
  }

  await releaseLeadResponsibilitiesTx(tx, profile.id)
  await tx.teamMember.deleteMany({ where: { profileId: profile.id } })

  let teamIds: string[] = []
  if (profile.isMaster) {
    const teams = await tx.team.findMany({
      where: { masterId: profile.id, deletedAt: null },
      select: { id: true },
    })
    teamIds = teams.map((team) => team.id)
    await softDeleteTeamsTx(tx, { teamIds, actorProfileId: input.actorProfileId, now: input.now })
    await tx.lead.updateMany({
      where: { managerId: profile.id, deletedAt: null },
      data: { deletedAt: input.now, deletedByProfileId: input.actorProfileId },
    })
  }

  // Libera o e-mail: sem o tombstone, o endereço segue preso e bloqueia nova adesão.
  await tx.profile.update({
    where: { id: profile.id },
    data: {
      deletedAt: input.now,
      deletedByProfileId: input.actorProfileId,
      email: removedProfileEmailFor(profile.id),
    },
  })

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.fullName,
    isMaster: profile.isMaster,
    teamIds,
  }
}

/** Há lead que aponte para o perfil (como responsável, closer, gestor ou dono do time), incluindo a lixeira. */
export async function profileHasLeadReferencesTx(
  tx: Prisma.TransactionClient,
  profileId: string,
): Promise<boolean> {
  const references = [
    { managerId: profileId },
    { assignedTo: profileId },
    { closerId: profileId },
    { team: { masterId: profileId } },
  ]
  // Filtro explícito em deletedAt: sem ele o cliente Prisma esconderia os leads da lixeira.
  const [active, trashed] = await Promise.all([
    tx.lead.count({ where: { OR: references, deletedAt: null } }),
    tx.lead.count({ where: { OR: references, deletedAt: { not: null } } }),
  ])
  return active + trashed > 0
}
