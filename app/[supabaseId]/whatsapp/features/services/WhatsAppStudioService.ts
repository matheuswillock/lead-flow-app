import { API_CLIENT_BASE } from "@/lib/route-map"
import type { Lead } from "@/app/[supabaseId]/board/features/context/BoardTypes"
import type {
  AssignConversationPayload,
  IWhatsAppStudioService,
  MediaUploadOrigin,
  SendMessagePayload,
  StartConversationPayload,
  UploadedWhatsAppMedia,
} from "./IWhatsAppStudioService"
import type {
  WhatsAppConnectionStateResponse,
  WhatsAppContactProfile,
  WhatsAppConversation,
  WhatsAppMessage,
  WhatsAppMessagePatch,
  WhatsAppMessageTranscriptionResult,
  WhatsAppTeamLeadOption,
  WhatsAppTeamTag,
} from "../context/WhatsAppStudioTypes"
import type {
  ConversationListFilters,
  LeadTagOption,
  TeamMemberOption,
} from "../context/WhatsAppStudioFilterTypes"

interface ApiOutput<T> {
  isValid?: boolean
  errorMessages?: string[]
  result?: T
}

function appendConversationListFilters(query: URLSearchParams, filters: ConversationListFilters) {
  const entries: Array<[string, string[]]> = [
    ["tagIds", filters.tagIds],
    ["leadStatuses", filters.leadStatuses],
    ["responsibleIds", filters.responsibleIds],
    ["sdrIds", filters.sdrIds],
    ["closerIds", filters.closerIds],
  ]
  for (const [key, values] of entries) {
    if (values.length > 0) query.set(key, values.join(","))
  }
}

async function parseOutput<T>(response: Response, fallbackMessage: string): Promise<T> {
  const data = (await response.json().catch(() => null)) as ApiOutput<T> | null
  if (!response.ok || !data?.isValid) {
    const message = data?.errorMessages?.[0] || fallbackMessage
    throw new Error(message)
  }
  return data.result as T
}

async function parseOutputOrValue<T>(response: Response, fallbackMessage: string): Promise<T> {
  const data = (await response.json().catch(() => null)) as ApiOutput<T> | T | null
  if (!response.ok || (data && typeof data === "object" && "isValid" in data && !data.isValid)) {
    const output = data as ApiOutput<T> | null
    throw new Error(output?.errorMessages?.[0] || fallbackMessage)
  }
  if (data && typeof data === "object" && "isValid" in data) {
    return (data as ApiOutput<T>).result as T
  }
  return data as T
}

export class WhatsAppStudioService implements IWhatsAppStudioService {
  async getContactProfile(teamId: string, conversationId: string): Promise<WhatsAppContactProfile> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations/${encodeURIComponent(conversationId)}/contact-profile`,
      { cache: "no-store" },
    )
    return parseOutput<WhatsAppContactProfile>(response, "Erro ao consultar perfil do WhatsApp")
  }

  async getConnectionState(teamId: string): Promise<WhatsAppConnectionStateResponse> {
    const response = await fetch(`${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/connection`, {
      cache: "no-store",
    })
    return parseOutput<WhatsAppConnectionStateResponse>(response, "Erro ao carregar conexão WhatsApp")
  }

  async connect(teamId: string): Promise<WhatsAppConnectionStateResponse> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/connection/connect`,
      { method: "POST" },
    )
    return parseOutput<WhatsAppConnectionStateResponse>(response, "Erro ao iniciar pareamento QR")
  }

  async disconnect(teamId: string): Promise<WhatsAppConnectionStateResponse> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/connection/disconnect`,
      { method: "POST" },
    )
    return parseOutput<WhatsAppConnectionStateResponse>(response, "Erro ao desconectar WhatsApp")
  }

  async toggleEnabled(
    teamId: string,
    isEnabled: boolean,
  ): Promise<WhatsAppConnectionStateResponse> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/connection/toggle`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isEnabled }),
      },
    )
    return parseOutput<WhatsAppConnectionStateResponse>(response, "Erro ao atualizar status")
  }

  async createAddonCheckout(
    teamId: string,
    billingCycle?: "monthly" | "quarterly" | "semiannual" | "annual",
  ): Promise<{ checkoutUrl: string }> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/addon-checkout`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(billingCycle ? { billingCycle } : {}),
      },
    )
    return parseOutput<{ checkoutUrl: string }>(response, "Erro ao iniciar contratação do add-on")
  }

  async listConversations(
    teamId: string,
    params?: {
      search?: string
      leadId?: string
      cursor?: string
      limit?: number
      filters?: ConversationListFilters
    },
  ): Promise<{ conversations: WhatsAppConversation[]; nextCursor: string | null }> {
    const query = new URLSearchParams()
    if (params?.search) query.set("search", params.search)
    if (params?.leadId) query.set("leadId", params.leadId)
    if (params?.cursor) query.set("cursor", params.cursor)
    if (params?.limit) query.set("limit", String(params.limit))
    if (params?.filters) appendConversationListFilters(query, params.filters)
    const suffix = query.toString() ? `?${query.toString()}` : ""
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations${suffix}`,
      { cache: "no-store" },
    )
    return parseOutput(response, "Erro ao carregar conversas")
  }

  async startOrGetConversation(
    teamId: string,
    payload: StartConversationPayload,
  ): Promise<{ conversation: WhatsAppConversation; initialMessage: WhatsAppMessage | null }> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    )
    return parseOutput(response, "Erro ao iniciar conversa")
  }

  async listMessages(
    teamId: string,
    conversationId: string,
    params?: { cursor?: string; limit?: number },
  ): Promise<{ messages: WhatsAppMessage[]; nextCursor: string | null }> {
    const query = new URLSearchParams()
    if (params?.cursor) query.set("cursor", params.cursor)
    if (params?.limit) query.set("limit", String(params.limit))
    const suffix = query.toString() ? `?${query.toString()}` : ""
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations/${encodeURIComponent(conversationId)}/messages${suffix}`,
      { cache: "no-store" },
    )
    return parseOutput(response, "Erro ao carregar mensagens")
  }

  async sendMessage(
    teamId: string,
    conversationId: string,
    payload: SendMessagePayload,
  ): Promise<WhatsAppMessage> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    )
    return parseOutput<WhatsAppMessage>(response, "Erro ao enviar mensagem")
  }

  async uploadConversationMedia(
    teamId: string,
    conversationId: string,
    file: File,
    origin?: MediaUploadOrigin,
  ): Promise<UploadedWhatsAppMedia> {
    const formData = new FormData()
    formData.append("file", file)
    if (origin) formData.append("origin", origin)
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations/${encodeURIComponent(conversationId)}/media`,
      {
        method: "POST",
        body: formData,
      },
    )
    return parseOutput<UploadedWhatsAppMedia>(response, "Erro ao enviar arquivo")
  }

  async linkLead(
    teamId: string,
    conversationId: string,
    leadId: string | null,
    action: "link" | "unlink" = "link",
  ): Promise<WhatsAppConversation> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations/${encodeURIComponent(conversationId)}/link-lead`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, action }),
      },
    )
    return parseOutput<WhatsAppConversation>(response, "Erro ao vincular lead")
  }

  async assignConversation(
    teamId: string,
    conversationId: string,
    payload: AssignConversationPayload,
  ): Promise<WhatsAppConversation> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations/${encodeURIComponent(conversationId)}/assign`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    )
    return parseOutput<WhatsAppConversation>(response, "Erro ao atribuir conversa")
  }

  async markAsRead(teamId: string, conversationId: string): Promise<void> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations/${encodeURIComponent(conversationId)}/read`,
      { method: "POST" },
    )
    await parseOutput(response, "Erro ao marcar conversa como lida")
  }

  async searchTeamLeads(
    supabaseId: string,
    teamId: string,
    search?: string,
  ): Promise<WhatsAppTeamLeadOption[]> {
    const query = new URLSearchParams({ limit: "30" })
    if (search?.trim()) query.set("search", search.trim())
    const response = await fetch(`${API_CLIENT_BASE}/leads?${query.toString()}`, {
      headers: {
        "x-supabase-user-id": supabaseId,
        "x-team-id": teamId,
      },
      cache: "no-store",
    })
    const result = await parseOutput<{ leads?: WhatsAppTeamLeadOption[] } | WhatsAppTeamLeadOption[]>(
      response,
      "Erro ao buscar leads do time",
    )
    if (Array.isArray(result)) return result
    return result?.leads ?? []
  }

  // --- chat-thread ---
  async editMessage(
    teamId: string,
    conversationId: string,
    messageId: string,
    content: string,
  ): Promise<WhatsAppMessagePatch> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      },
    )
    return parseOutput<WhatsAppMessagePatch>(response, "Não foi possível editar a mensagem")
  }

  async deleteMessage(
    teamId: string,
    conversationId: string,
    messageId: string,
  ): Promise<WhatsAppMessagePatch> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`,
      { method: "DELETE" },
    )
    return parseOutput<WhatsAppMessagePatch>(response, "Não foi possível apagar a mensagem")
  }

  async transcribeMessage(
    teamId: string,
    conversationId: string,
    messageId: string,
    options?: { regenerate?: boolean },
  ): Promise<WhatsAppMessageTranscriptionResult> {
    const response = await fetch(
      `${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/whatsapp-studio/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/transcribe`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerate: Boolean(options?.regenerate) }),
      },
    )
    return parseOutput<WhatsAppMessageTranscriptionResult>(
      response,
      "Não foi possível iniciar a transcrição do áudio",
    )
  }

  async getLeadById(supabaseId: string, teamId: string, leadId: string): Promise<Lead | null> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/${encodeURIComponent(leadId)}`, {
      headers: { "x-supabase-user-id": supabaseId, "x-team-id": teamId },
      cache: "no-store",
    })
    return parseOutput<Lead | null>(response, "Não foi possível carregar os dados do lead")
  }

  async listTeamLeadTags(supabaseId: string, teamId: string): Promise<WhatsAppTeamTag[]> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/tags`, {
      headers: { "x-supabase-user-id": supabaseId, "x-team-id": teamId },
      cache: "no-store",
    })
    return parseOutputOrValue<WhatsAppTeamTag[]>(response, "Erro ao carregar etiquetas")
  }

  async addLeadTag(supabaseId: string, teamId: string, leadId: string, tagId: string): Promise<void> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/${encodeURIComponent(leadId)}/tags`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-supabase-user-id": supabaseId,
        "x-team-id": teamId,
      },
      body: JSON.stringify({ tagId }),
    })
    await parseOutput(response, "Erro ao adicionar etiqueta")
  }

  async removeLeadTag(
    supabaseId: string,
    teamId: string,
    leadId: string,
    tagId: string,
  ): Promise<void> {
    const response = await fetch(
      `${API_CLIENT_BASE}/leads/${encodeURIComponent(leadId)}/tags/${encodeURIComponent(tagId)}`,
      { method: "DELETE", headers: { "x-supabase-user-id": supabaseId, "x-team-id": teamId } },
    )
    await parseOutput(response, "Erro ao remover etiqueta")
  }

  // --- conversation-list ---
  async listTeamTags(supabaseId: string, teamId: string): Promise<LeadTagOption[]> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/tags`, {
      headers: { "x-supabase-user-id": supabaseId, "x-team-id": teamId },
      cache: "no-store",
    })
    return parseOutputOrValue<LeadTagOption[]>(response, "Erro ao carregar etiquetas")
  }

  async createTeamTag(
    supabaseId: string,
    teamId: string,
    payload: { name: string; color: string },
  ): Promise<LeadTagOption> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/tags`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-supabase-user-id": supabaseId,
        "x-team-id": teamId,
      },
      body: JSON.stringify(payload),
    })
    return parseOutputOrValue<LeadTagOption>(response, "Erro ao criar etiqueta")
  }

  async deleteTeamTag(supabaseId: string, teamId: string, tagId: string): Promise<void> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/tags/${encodeURIComponent(tagId)}`, {
      method: "DELETE",
      headers: { "x-supabase-user-id": supabaseId, "x-team-id": teamId },
    })
    await parseOutput(response, "Erro ao apagar etiqueta")
  }

  async updateTeamTag(
    supabaseId: string,
    teamId: string,
    tagId: string,
    payload: { name: string; color: string },
  ): Promise<LeadTagOption> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/tags/${encodeURIComponent(tagId)}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-supabase-user-id": supabaseId,
        "x-team-id": teamId,
      },
      body: JSON.stringify(payload),
    })
    return parseOutputOrValue<LeadTagOption>(response, "Erro ao atualizar etiqueta")
  }

  async listTeamMemberOptions(supabaseId: string, teamId: string): Promise<TeamMemberOption[]> {
    const response = await fetch(`${API_CLIENT_BASE}/teams/${encodeURIComponent(teamId)}/members`, {
      headers: { "x-supabase-user-id": supabaseId },
      cache: "no-store",
    })
    const data = (await response.json().catch(() => null)) as
      | ApiOutput<{
          members?: Array<{
            profileId: string
            role: string
            functions?: string[]
            name?: string | null
            email?: string | null
            profileIconUrl?: string | null
            profile?: { fullName?: string | null; email?: string; profileIconUrl?: string | null }
          }>
        }>
      | null
    if (!response.ok || !data?.isValid) return []
    return (data.result?.members ?? []).map((member) => ({
      profileId: member.profileId,
      fullName: member.name ?? member.profile?.fullName ?? null,
      email: member.email ?? member.profile?.email ?? "",
      profileIconUrl: member.profileIconUrl ?? member.profile?.profileIconUrl ?? null,
      role: member.role,
      functions: member.functions ?? [],
    }))
  }

  // --- create-lead ---
  async createLeadAndLink(
    supabaseId: string,
    teamId: string,
    conversationId: string,
    payload: { name: string; phone?: string | null },
  ): Promise<WhatsAppConversation> {
    const phone = payload.phone?.trim()
    const response = await fetch(`${API_CLIENT_BASE}/leads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-supabase-user-id": supabaseId,
        "x-team-id": teamId,
      },
      body: JSON.stringify({ name: payload.name.trim(), phone: phone || undefined }),
    })
    const lead = await parseOutput<{ id: string }>(response, "Erro ao criar lead")
    try {
      return await this.linkLead(teamId, conversationId, lead.id)
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Erro ao vincular lead"
      throw new Error(`Lead criado (id ${lead.id}), mas não foi atrelado à conversa: ${reason}`)
    }
  }
}

export const whatsAppStudioService = new WhatsAppStudioService()
