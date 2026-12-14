import { Output } from "@/lib/output"
import type { IFeatureWaitlistRepository } from "@/app/api/infra/data/repositories/featureWaitlist/IFeatureWaitlistRepository"
import { featureWaitlistRepository } from "@/app/api/infra/data/repositories/featureWaitlist/FeatureWaitlistRepository"
import type { WaitlistJoinedEventInput } from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"
import { notifyWaitlistJoinedSafe } from "@/app/api/useCases/backofficeEventNotifier/notifyBackofficeEventSafe"
import type {
  FeatureWaitlistAccessContext,
  GetFeatureWaitlistStatusInput,
  IFeatureWaitlistUseCase,
  JoinFeatureWaitlistInput,
} from "./IFeatureWaitlistUseCase"

export type FeatureWaitlistUseCaseErrorCode = "FORBIDDEN" | "NOT_FOUND" | "VALIDATION" | "INTERNAL"

function canAccessFeatureWaitlist(ctx: FeatureWaitlistAccessContext): boolean {
  return ctx.isMaster || ctx.role === "manager"
}

function resolveRequesterRole(ctx: FeatureWaitlistAccessContext): "master" | "manager" {
  return ctx.isMaster ? "master" : "manager"
}

export class FeatureWaitlistUseCase implements IFeatureWaitlistUseCase {
  constructor(
    private readonly repository: IFeatureWaitlistRepository = featureWaitlistRepository,
    private readonly notifyWaitlistJoined: (
      input: WaitlistJoinedEventInput
    ) => Promise<void> = notifyWaitlistJoinedSafe
  ) {}

  async getStatus(input: GetFeatureWaitlistStatusInput): Promise<Output> {
    try {
      if (!canAccessFeatureWaitlist(input)) {
        return new Output(
          false,
          [],
          ["Apenas usuários Master ou Manager podem acessar a lista de espera"],
          { code: "FORBIDDEN" satisfies FeatureWaitlistUseCaseErrorCode }
        )
      }

      const featureSlug = input.featureSlug.trim()
      if (!featureSlug) {
        return new Output(false, [], ["Informe o slug da funcionalidade"], {
          code: "VALIDATION" satisfies FeatureWaitlistUseCaseErrorCode,
        })
      }

      const [feature, requester] = await Promise.all([
        this.repository.findFeatureBySlug(featureSlug),
        this.repository.findRequesterContext(input.profileId, input.teamId),
      ])

      if (!feature || !feature.isActive || !feature.waitlistEnabled) {
        return new Output(
          false,
          [],
          ["Esta funcionalidade não está com a lista de espera ativa"],
          { code: "NOT_FOUND" satisfies FeatureWaitlistUseCaseErrorCode }
        )
      }

      const existing = await this.repository.findEntryByFeatureAndProfile(feature.id, input.profileId)

      return new Output(true, [], [], {
        feature: {
          id: feature.id,
          slug: feature.slug,
          name: feature.name,
          description: feature.description,
        },
        requester: {
          name: requester?.fullName ?? requester?.email ?? "Gestor",
          email: requester?.email ?? "",
          phone: existing?.contactPhone ?? requester?.phone ?? "",
          teamName: requester?.teamName ?? "",
          accountName: requester?.accountName ?? "",
          role: resolveRequesterRole(input),
        },
        isJoined: Boolean(existing),
        entry: existing
          ? {
              id: existing.id,
              contactPhone: existing.contactPhone ?? "",
              notes: existing.notes ?? "",
              createdAt: existing.createdAt.toISOString(),
              updatedAt: existing.updatedAt.toISOString(),
            }
          : null,
      })
    } catch (error) {
      console.error("[FeatureWaitlistUseCase][getStatus]", error)
      return new Output(false, [], ["Erro ao consultar lista de espera"], {
        code: "INTERNAL" satisfies FeatureWaitlistUseCaseErrorCode,
      })
    }
  }

  async join(input: JoinFeatureWaitlistInput): Promise<Output> {
    try {
      if (!canAccessFeatureWaitlist(input)) {
        return new Output(
          false,
          [],
          ["Apenas usuários Master ou Manager podem entrar na lista de espera"],
          { code: "FORBIDDEN" satisfies FeatureWaitlistUseCaseErrorCode }
        )
      }

      const featureSlug = input.featureSlug.trim()
      if (!featureSlug) {
        return new Output(false, [], ["Informe o slug da funcionalidade"], {
          code: "VALIDATION" satisfies FeatureWaitlistUseCaseErrorCode,
        })
      }

      const feature = await this.repository.findFeatureBySlug(featureSlug)
      if (!feature || !feature.isActive || !feature.waitlistEnabled) {
        return new Output(
          false,
          [],
          ["Esta funcionalidade não está com a lista de espera ativa"],
          { code: "NOT_FOUND" satisfies FeatureWaitlistUseCaseErrorCode }
        )
      }

      const requester = await this.repository.findRequesterContext(input.profileId, input.teamId)
      if (!requester) {
        return new Output(false, [], ["Perfil do solicitante não encontrado"], {
          code: "NOT_FOUND" satisfies FeatureWaitlistUseCaseErrorCode,
        })
      }

      const requesterRole = resolveRequesterRole(input)
      const normalizedPhone = input.contactPhone?.trim() || requester.phone?.trim() || null
      const normalizedNotes = input.notes?.trim() ? input.notes.trim().slice(0, 600) : null

      const { entry, created } = await this.repository.upsertEntry({
        featureId: feature.id,
        profileId: input.profileId,
        teamId: input.teamId,
        teamName: requester.teamName,
        accountName: requester.accountName,
        requesterRole,
        contactPhone: normalizedPhone,
        notes: normalizedNotes,
      })

      if (created) {
        await this.notifyWaitlistJoined({
          waitlistEntryId: entry.id,
          featureSlug: feature.slug,
          featureName: feature.name,
          profileId: input.profileId,
          userName: requester.fullName ?? requester.email,
          userEmail: requester.email,
          userPhone: normalizedPhone,
          userRole: requesterRole,
          accountName: requester.accountName,
          teamName: requester.teamName,
          notes: normalizedNotes,
          createdAt: entry.createdAt,
        })
      }

      return new Output(
        true,
        [
          created
            ? "Você entrou na lista de espera com sucesso"
            : "Seus dados na lista de espera foram atualizados",
        ],
        [],
        {
          created,
          isJoined: true,
          entry: {
            id: entry.id,
            contactPhone: entry.contactPhone ?? "",
            notes: entry.notes ?? "",
            createdAt: entry.createdAt.toISOString(),
            updatedAt: entry.updatedAt.toISOString(),
          },
        }
      )
    } catch (error) {
      console.error("[FeatureWaitlistUseCase][join]", error)
      return new Output(false, [], ["Erro ao registrar entrada na lista de espera"], {
        code: "INTERNAL" satisfies FeatureWaitlistUseCaseErrorCode,
      })
    }
  }
}

export const featureWaitlistUseCase = new FeatureWaitlistUseCase(
  featureWaitlistRepository,
  notifyWaitlistJoinedSafe
)
