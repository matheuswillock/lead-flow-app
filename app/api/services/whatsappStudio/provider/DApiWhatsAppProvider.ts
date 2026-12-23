import type {
  DApiQrCodeResult,
  DApiQuotedMessage,
  DApiContactProfile,
  DApiSendMessageResult,
  DApiSessionResult,
  IDApiWhatsAppProvider,
} from "./IDApiWhatsAppProvider"
import { whatsAppStudioRepository } from "@/app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository"

const DEFAULT_DAPI_BASE_URL = "https://api.d-api.cloud"
const DEFAULT_TIMEOUT_MS = 15_000

const SESSION_WEBHOOK_EVENTS = [
  "connection.qrcode",
  "connection.status",
  "messages.received",
  "messages.sent",
  "message.delivered",
  "message.read",
] as const

/** ContextInfo do proto da D-API para responder a uma mensagem. */
function buildQuotedContextInfo(quoted: DApiQuotedMessage) {
  return {
    stanzaId: quoted.externalMessageId,
    participant: quoted.participantJid,
    remoteJid: quoted.remoteJid,
    quotedMessage: { conversation: quoted.text },
  }
}

export class DApiProviderError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code?: string,
  ) {
    super(message)
    this.name = "DApiProviderError"
  }
}

export function normalizeDapiPhone(raw: string): string {
  return raw.replace(/\D/g, "")
}

// D-API devolve a foto em `avatar` (URL persistida em S3); os demais nomes ficam como fallback.
function readAvatarUrl(source: Record<string, unknown>): string | null {
  for (const key of ["avatar", "avatarUrl", "url", "profilePictureUrl"]) {
    const value = source[key]
    if (typeof value === "string" && value) return value
  }
  return null
}

function readBusinessProfile(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined
  const source = value as Record<string, unknown>
  const profile: Record<string, unknown> = {}

  for (const key of ["email", "address", "description"]) {
    if (typeof source[key] === "string") profile[key] = source[key]
  }
  if (Array.isArray(source.websites)) {
    profile.websites = source.websites.filter((website): website is string => typeof website === "string")
  }
  if (Array.isArray(source.categories)) {
    profile.categories = source.categories.flatMap((category) =>
      category &&
      typeof category === "object" &&
      "name" in category &&
      typeof category.name === "string"
        ? [{ name: category.name }]
        : [],
    )
  }

  return Object.keys(profile).length ? profile : undefined
}

function readContactProfile(data: Record<string, unknown>): DApiContactProfile {
  const source =
    data.data && typeof data.data === "object" ? (data.data as Record<string, unknown>) : data
  const stringOrNull = (key: string) =>
    typeof source[key] === "string" && source[key] ? (source[key] as string) : null
  const businessProfile = readBusinessProfile(source.businessProfile)

  return {
    phone: stringOrNull("phone"),
    contactName: stringOrNull("contactName"),
    pushName: stringOrNull("pushName"),
    username: stringOrNull("username"),
    isBusiness: source.isBusiness === true,
    isOfficial: source.isOfficial === true,
    isOnWhatsApp: source.isOnWhatsApp === true,
    status: stringOrNull("status"),
    avatar: readAvatarUrl(source),
    ...(businessProfile ? { businessProfile } : {}),
  }
}

export class DApiWhatsAppProvider implements IDApiWhatsAppProvider {
  constructor(
    private readonly config: {
      apiKey?: string
      baseUrl?: string
      fetchFn?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
      resolveCredentials?: () => Promise<{ apiKey: string | null; baseUrl: string | null } | null>
    } = {},
  ) {}

  private async resolveAuth(): Promise<{ apiKey: string; baseUrl: string }> {
    const explicitKey = this.config.apiKey?.trim()
    const explicitBase = this.config.baseUrl?.trim()

    if (explicitKey !== undefined) {
      if (!explicitKey) {
        throw new DApiProviderError(
          "Token da D-API não configurado. Configure no Backoffice em WhatsApp Studio.",
          500,
          "MISSING_API_KEY",
        )
      }
      return {
        apiKey: explicitKey,
        baseUrl: (explicitBase || process.env.DAPI_BASE_URL || DEFAULT_DAPI_BASE_URL).replace(/\/+$/, ""),
      }
    }

    const dbConfig = this.config.resolveCredentials
      ? await this.config.resolveCredentials()
      : await whatsAppStudioRepository.getBackofficeDapiConfig().catch(() => null)

    const apiKey = (dbConfig?.apiKey ?? process.env.DAPI_API_KEY ?? "").trim()
    if (!apiKey) {
      throw new DApiProviderError(
        "Token da D-API não configurado. Configure no Backoffice em WhatsApp Studio.",
        500,
        "MISSING_API_KEY",
      )
    }

    const rawBase = (
      explicitBase ??
      dbConfig?.baseUrl ??
      process.env.DAPI_BASE_URL ??
      DEFAULT_DAPI_BASE_URL
    ).trim()

    return {
      apiKey,
      baseUrl: (rawBase || DEFAULT_DAPI_BASE_URL).replace(/\/+$/, ""),
    }
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const { apiKey, baseUrl } = await this.resolveAuth()
    const fetchFn = this.config.fetchFn ?? fetch
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS)

    try {
      const response = await fetchFn(`${baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: apiKey,
          ...(init.headers ?? {}),
        },
      })

      const text = await response.text()
      const parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {}

      if (!response.ok) {
        const message =
          (typeof parsed.error === "string" && parsed.error) ||
          (typeof parsed.message === "string" && parsed.message) ||
          `D-API HTTP ${response.status}`
        const code = typeof parsed.code === "string" ? parsed.code : undefined
        throw new DApiProviderError(message, response.status, code)
      }

      return parsed as T
    } finally {
      clearTimeout(timeoutId)
    }
  }

  async createSession(input: { sessionId: string; webhookUrl: string }): Promise<void> {
    const events = Object.fromEntries(
      SESSION_WEBHOOK_EVENTS.map((eventName) => [
        eventName,
        { enabled: true, webhookUrl: input.webhookUrl },
      ]),
    )

    try {
      await this.request("/api/v1/sessions", {
        method: "POST",
        body: JSON.stringify({
          sessionId: input.sessionId,
          connectionMode: "qr",
          historySync: false,
          ignoreGroups: true,
          ignoreStatus: true,
          receiveCalls: false,
          webhookUrl: input.webhookUrl,
          webhookConfig: {
            enabled: true,
            type: "single",
            events,
          },
        }),
      })
    } catch (error) {
      // Sessão já provisionada na D-API pode seguir, mas garantimos o webhook atualizado.
      if (error instanceof DApiProviderError && error.statusCode === 409) {
        await this.request(`/api/v1/sessions/${encodeURIComponent(input.sessionId)}/webhook-config`, {
          method: "POST",
          body: JSON.stringify({
            enabled: true,
            type: "single",
            events,
          }),
        }).catch((webhookError) => {
          console.warn("[DApiWhatsAppProvider.createSession] webhook-config sync failed", webhookError)
        })
        return
      }
      throw error
    }
  }

  async getQrCode(sessionId: string): Promise<DApiQrCodeResult> {
    const data = await this.request<Record<string, unknown>>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/qr`,
      { method: "GET" },
    )

    return {
      sessionId: typeof data.sessionId === "string" ? data.sessionId : sessionId,
      status: typeof data.status === "string" ? data.status : "connecting",
      qrCode: typeof data.qrCode === "string" ? data.qrCode : null,
      qrCodeImage: typeof data.qrCodeImage === "string" ? data.qrCodeImage : null,
      qrCodeUpdatedAt: typeof data.qrCodeUpdatedAt === "string" ? data.qrCodeUpdatedAt : null,
    }
  }

  async reconnectSession(sessionId: string): Promise<void> {
    await this.request(`/api/v1/sessions/${encodeURIComponent(sessionId)}/connect`, {
      method: "GET",
    })
  }

  async getSession(sessionId: string): Promise<DApiSessionResult | null> {
    try {
      const data = await this.request<Record<string, unknown>>(
        `/api/v1/sessions/${encodeURIComponent(sessionId)}`,
        { method: "GET" },
      )
      const nested =
        data.session && typeof data.session === "object"
          ? (data.session as Record<string, unknown>)
          : data

      return {
        sessionId: typeof nested.sessionId === "string" ? nested.sessionId : sessionId,
        status: typeof nested.status === "string" ? nested.status : "disconnected",
        phoneNumber: typeof nested.phoneNumber === "string" ? nested.phoneNumber : null,
        displayName:
          typeof nested.displayName === "string"
            ? nested.displayName
            : typeof nested.name === "string"
              ? nested.name
              : null,
      }
    } catch (error) {
      if (error instanceof DApiProviderError && error.statusCode === 404) {
        return null
      }
      throw error
    }
  }

  async disconnectSession(sessionId: string): Promise<void> {
    try {
      await this.request(`/api/v1/sessions/${encodeURIComponent(sessionId)}/disconnect`, {
        method: "POST",
        body: JSON.stringify({}),
      })
    } catch (error) {
      if (error instanceof DApiProviderError && error.statusCode === 404) {
        return
      }
      throw error
    }
  }

  async getContactAvatar(input: { sessionId: string; phone: string }): Promise<string | null> {
    const phone = normalizeDapiPhone(input.phone)
    if (!phone) return null

    try {
      const query = new URLSearchParams({ sessionId: input.sessionId })
      const data = await this.request<Record<string, unknown>>(
        `/api/v1/contacts/${encodeURIComponent(phone)}/avatar?${query.toString()}`,
        { method: "GET" },
      )

      const direct = readAvatarUrl(data)
      if (direct) return direct

      const nested =
        data.data && typeof data.data === "object"
          ? (data.data as Record<string, unknown>)
          : null
      if (!nested) return null

      return readAvatarUrl(nested)
    } catch (error) {
      if (error instanceof DApiProviderError) {
        if (
          error.statusCode === 404 ||
          error.statusCode === 429 ||
          error.code === "NO_PROFILE_PICTURE" ||
          error.code === "PROFILE_PICTURE_HIDDEN" ||
          error.code === "AVATAR_FETCH_FAILED"
        ) {
          return null
        }
      }
      return null
    }
  }

  async getContactProfile(input: {
    sessionId: string
    phone: string
    force?: boolean
  }): Promise<DApiContactProfile> {
    const phone = normalizeDapiPhone(input.phone)
    if (!phone) throw new DApiProviderError("Número de telefone inválido", 400)
    const query = new URLSearchParams({ sessionId: input.sessionId })
    if (input.force) query.set("force", "true")
    const data = await this.request<Record<string, unknown>>(
      `/api/v1/contacts/${encodeURIComponent(phone)}?${query.toString()}`,
      { method: "GET" },
    )
    return readContactProfile(data)
  }

  async sendText(input: {
    sessionId: string
    to: string
    text: string
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult> {
    return this.postMessage("/api/v1/messages/send/text", {
      sessionId: input.sessionId,
      to: normalizeDapiPhone(input.to),
      text: input.text,
      ...(input.quoted ? { contextInfo: buildQuotedContextInfo(input.quoted) } : {}),
    })
  }

  async editMessage(input: {
    sessionId: string
    to: string
    externalMessageId: string
    text: string
  }): Promise<void> {
    await this.request(`/api/v1/messages/${encodeURIComponent(input.externalMessageId)}`, {
      method: "PUT",
      body: JSON.stringify({
        sessionId: input.sessionId,
        to: normalizeDapiPhone(input.to),
        text: input.text,
      }),
    })
  }

  async deleteMessage(input: {
    sessionId: string
    to: string
    externalMessageId: string
    forEveryone: boolean
  }): Promise<void> {
    await this.request(`/api/v1/chats/messages/${encodeURIComponent(input.externalMessageId)}`, {
      method: "DELETE",
      body: JSON.stringify({
        sessionId: input.sessionId,
        to: normalizeDapiPhone(input.to),
        forEveryone: input.forEveryone,
      }),
    })
  }

  async sendImage(input: {
    sessionId: string
    to: string
    image: string
    caption?: string
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult> {
    return this.postMessage("/api/v1/messages/send/image", {
      sessionId: input.sessionId,
      to: normalizeDapiPhone(input.to),
      image: input.image,
      ...(input.caption ? { caption: input.caption } : {}),
      ...(input.quoted ? { contextInfo: buildQuotedContextInfo(input.quoted) } : {}),
    })
  }

  async sendAudio(input: {
    sessionId: string
    to: string
    audio: string
    ptt?: boolean
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult> {
    return this.postMessage("/api/v1/messages/send/audio", {
      sessionId: input.sessionId,
      to: normalizeDapiPhone(input.to),
      audio: input.audio,
      ptt: input.ptt ?? true,
      ...(input.quoted ? { contextInfo: buildQuotedContextInfo(input.quoted) } : {}),
    })
  }

  async sendVideo(input: {
    sessionId: string
    to: string
    video: string
    caption?: string
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult> {
    return this.postMessage("/api/v1/messages/send/video", {
      sessionId: input.sessionId,
      to: normalizeDapiPhone(input.to),
      video: input.video,
      ...(input.caption ? { caption: input.caption } : {}),
      ...(input.quoted ? { contextInfo: buildQuotedContextInfo(input.quoted) } : {}),
    })
  }

  async sendDocument(input: {
    sessionId: string
    to: string
    document: string
    fileName?: string
    mimetype?: string
    caption?: string
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult> {
    return this.postMessage("/api/v1/messages/send/document", {
      sessionId: input.sessionId,
      to: normalizeDapiPhone(input.to),
      document: input.document,
      ...(input.fileName ? { fileName: input.fileName } : {}),
      ...(input.mimetype ? { mimetype: input.mimetype } : {}),
      ...(input.caption ? { caption: input.caption } : {}),
      ...(input.quoted ? { contextInfo: buildQuotedContextInfo(input.quoted) } : {}),
    })
  }

  private async postMessage(
    path: string,
    payload: Record<string, unknown>,
  ): Promise<DApiSendMessageResult> {
    const data = await this.request<Record<string, unknown>>(path, {
      method: "POST",
      body: JSON.stringify(payload),
    })

    const nested =
      data.data && typeof data.data === "object"
        ? (data.data as Record<string, unknown>)
        : null

    const messageId =
      (typeof data.messageId === "string" && data.messageId) ||
      (typeof data.id === "string" && data.id) ||
      (nested && typeof nested.messageId === "string" && nested.messageId) ||
      (nested && typeof nested.id === "string" && nested.id) ||
      null

    return {
      messageId,
      status: typeof data.status === "string" ? data.status : "sent",
    }
  }
}

export const dApiWhatsAppProvider = new DApiWhatsAppProvider()
