import { isBetaGroupEligible } from "@/lib/features/is-beta-group-eligible"
import type { IBackofficeBetaService } from "./IBackofficeBetaService"
import type {
  AddBetaUserPayload,
  BetaClientSearchResult,
  BetaFeatureItem,
  BetaGrantItem,
  BetaGrantTeamItem,
  RawBetaGrant,
  UpdateBetaUserPayload,
} from "../context/BackofficeBetaTypes"
import { API_CLIENT_BASE } from "@/lib/route-map";

export class BackofficeBetaService implements IBackofficeBetaService {
  constructor(private readonly grantType: "BETA" | "EXEMPT" = "BETA") {}

  private get grantSegment() {
    return this.grantType === "EXEMPT" ? "exempt-users" : "beta-users"
  }

  async listBetaFeatures(): Promise<BetaFeatureItem[]> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/features`, { cache: "no-store" })
    const data = await res.json()
    if (!data.isValid) throw new Error(data.errorMessages?.[0] ?? "Erro ao listar funcionalidades")
    const all = (data.result ?? []) as Array<{
      id: string
      slug: string
      name: string
      productSlug?: string | null
      accessMode?: string
      betaEnabled: boolean
      chargeDuringBeta?: boolean
      inheritParentSettings: boolean
      grants: Array<BetaGrantItem & { grantType?: "BETA" | "EXEMPT" }>
    }>
    return all
      .filter((f) => {
        if (this.grantType !== "EXEMPT") {
          return isBetaGroupEligible(f)
        }
        const isPaidAddonMode = f.accessMode === "PAID" || f.accessMode === "ADDON"
        const isBaseCrmFeature =
          f.productSlug === "crm" ||
          f.slug === "crm" ||
          f.slug.startsWith("crm-") ||
          f.slug === "discador"
        return isPaidAddonMode && !isBaseCrmFeature && !f.inheritParentSettings
      })
      .map((f) => ({
        id: f.id,
        slug: f.slug,
        name: f.name,
        chargeDuringBeta: f.chargeDuringBeta === true,
        grants: (f.grants ?? []).filter((grant) =>
          this.grantType === "EXEMPT" ? grant.grantType === "EXEMPT" : grant.grantType !== "EXEMPT"
        ),
      }))
  }

  async listBetaUsers(featureId: string): Promise<BetaGrantItem[]> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/features/${featureId}/${this.grantSegment}`, {
      cache: "no-store",
    })
    const data = await res.json()
    if (!data.isValid) throw new Error(data.errorMessages?.[0] ?? "Erro ao listar usuários")
    return data.result ?? []
  }

  async addBetaUser(featureId: string, payload: AddBetaUserPayload): Promise<RawBetaGrant> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/features/${featureId}/${this.grantSegment}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    if (!data.isValid) throw new Error(data.errorMessages?.[0] ?? "Erro ao adicionar usuário")
    return data.result
  }

  async updateBetaUser(featureId: string, payload: UpdateBetaUserPayload): Promise<RawBetaGrant> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/features/${featureId}/${this.grantSegment}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    if (!data.isValid) throw new Error(data.errorMessages?.[0] ?? "Erro ao atualizar escopo")
    return data.result
  }

  async removeBetaUser(featureId: string, profileId: string): Promise<void> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/features/${featureId}/${this.grantSegment}/${profileId}`, {
      method: "DELETE",
    })
    const data = await res.json()
    if (!data.isValid) throw new Error(data.errorMessages?.[0] ?? "Erro ao remover usuário")
  }

  async searchMasters(query: string, page: number): Promise<BetaClientSearchResult> {
    const search = new URLSearchParams({
      page: String(page),
      pageSize: "10",
      mastersOnly: "true",
    })
    if (query.trim()) search.set("q", query.trim())
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/platform-users?${search.toString()}`, {
      cache: "no-store",
    })
    const data = await res.json()
    if (!data.isValid) throw new Error(data.errorMessages?.[0] ?? "Erro ao buscar masters")
    return {
      items: (data.result?.items ?? []).map(
        (c: { id: string; fullName: string | null; email: string; profileIconUrl: string | null }) => ({
          id: c.id,
          fullName: c.fullName ?? c.email,
          email: c.email,
          profileIconUrl: c.profileIconUrl,
        })
      ),
      pagination: data.result?.pagination ?? {
        page,
        pageSize: 10,
        totalItems: 0,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    }
  }

  async getMasterTeams(masterId: string): Promise<BetaGrantTeamItem[]> {
    const res = await fetch(`${API_CLIENT_BASE}/backoffice/platform-users/${masterId}/teams`, {
      cache: "no-store",
    })
    const data = await res.json()
    if (!data.isValid) throw new Error(data.errorMessages?.[0] ?? "Erro ao carregar times do master")
    return (data.result ?? []) as BetaGrantTeamItem[]
  }
}
