import { Output } from "@/lib/output"
import {
  backofficeMasterTransferRepository,
  type IBackofficeMasterTransferRepository,
  type MasterTransferContext,
  type MasterTransferProfile,
} from "@/app/api/infra/data/repositories/backoffice/MasterTransferRepository/BackofficeMasterTransferRepository"

export const MASTER_NOT_FOUND = "Master atual não encontrado"
export const CANDIDATE_NOT_FOUND = "Membro não encontrado"

export interface MasterTransferPerson {
  id: string
  name: string
  email: string
}

export interface MasterTransferPreview {
  from: MasterTransferPerson
  to: MasterTransferPerson
  teamCount: number
  leadCount: number
  operatorCount: number
  subscriptionStatus: string | null
  userTypeSlug: string | null
  featureGrantCount: number
  /** Motivo que impede a troca; null quando a troca pode seguir. */
  blockedReason: string | null
}

export interface MasterTransferInput {
  masterId: string
  newMasterId: string
}

export interface MasterTransferResult {
  newMasterId: string
  previousMasterId: string
  teamIds: string[]
  supabaseIds: string[]
}

/** Primeira regra que impede a troca, na ordem em que o operador precisa resolvê-las. */
export function resolveTransferBlock(context: MasterTransferContext): string | null {
  const { currentMaster, candidate } = context
  if (!currentMaster || !currentMaster.isMaster || currentMaster.deletedAt) return MASTER_NOT_FOUND
  if (!candidate || candidate.deletedAt) return CANDIDATE_NOT_FOUND
  if (candidate.id === currentMaster.id) return "Este membro já é o master da conta"
  if (!candidate.supabaseId) {
    return "O membro ainda não tem login criado. Reenvie o convite e tente de novo depois do primeiro acesso"
  }
  if (!context.candidateIsAccountMember) {
    return "O membro não pertence a nenhum time desta conta. Adicione-o a um time antes de torná-lo master"
  }
  if (context.candidateOwnsAccount) {
    return "Este membro já é master de outra conta. Juntar duas contas não é suportado"
  }
  return null
}

/** E-mail digitado confere com o do novo master, sem diferenciar maiúsculas e espaços. */
export function emailConfirms(typed: string, expected: string): boolean {
  return typed.trim().toLowerCase() === expected.trim().toLowerCase()
}

function toPerson(profile: MasterTransferProfile): MasterTransferPerson {
  return { id: profile.id, name: profile.fullName?.trim() || profile.email, email: profile.email }
}

export class BackofficeMasterTransferUseCase {
  constructor(private readonly repository: IBackofficeMasterTransferRepository = backofficeMasterTransferRepository) {}

  async preview(input: MasterTransferInput): Promise<Output> {
    try {
      const context = await this.repository.findTransferContext(input.masterId, input.newMasterId)
      const blockedReason = resolveTransferBlock(context)
      if (blockedReason === MASTER_NOT_FOUND || blockedReason === CANDIDATE_NOT_FOUND) {
        return new Output(false, [], [blockedReason], null)
      }

      const preview: MasterTransferPreview = {
        from: toPerson(context.currentMaster!),
        to: toPerson(context.candidate!),
        teamCount: context.activeTeamCount,
        leadCount: context.leadCount,
        operatorCount: context.operatorCount,
        subscriptionStatus: context.subscriptionStatus,
        userTypeSlug: context.userTypeSlug,
        featureGrantCount: context.featureGrantCount,
        blockedReason,
      }
      return new Output(true, [], [], preview)
    } catch (error) {
      console.error("[BackofficeMasterTransferUseCase][preview]", error)
      return new Output(false, [], ["Erro ao carregar a prévia da troca de master"], null)
    }
  }

  async execute(
    input: MasterTransferInput & { confirmEmail: string; actor: { profileId: string; backofficeEmail: string } },
  ): Promise<Output> {
    try {
      const context = await this.repository.findTransferContext(input.masterId, input.newMasterId)
      const blockedReason = resolveTransferBlock(context)
      if (blockedReason) return new Output(false, [], [blockedReason], null)

      const currentMaster = context.currentMaster!
      const candidate = context.candidate!
      if (!emailConfirms(input.confirmEmail, candidate.email)) {
        return new Output(false, [], ["O e-mail digitado não confere com o do novo master"], null)
      }

      await this.repository.transferAccount(currentMaster.id, candidate.id, {
        actorProfileId: input.actor.profileId,
        source: "backoffice",
      })

      const result: MasterTransferResult = {
        newMasterId: candidate.id,
        previousMasterId: currentMaster.id,
        teamIds: context.teamIds,
        supabaseIds: [currentMaster.supabaseId, candidate.supabaseId].filter((id): id is string => Boolean(id)),
      }
      console.info("[BackofficeMasterTransferUseCase][execute]", {
        previousMasterId: currentMaster.id,
        newMasterId: candidate.id,
        teamCount: context.teamIds.length,
        actorProfileId: input.actor.profileId,
        actorEmail: input.actor.backofficeEmail,
      })
      return new Output(true, ["Master da conta alterado"], [], result)
    } catch (error) {
      console.error("[BackofficeMasterTransferUseCase][execute]", error)
      return new Output(false, [], ["Erro ao trocar o master da conta"], null)
    }
  }
}

export const backofficeMasterTransferUseCase = new BackofficeMasterTransferUseCase()
