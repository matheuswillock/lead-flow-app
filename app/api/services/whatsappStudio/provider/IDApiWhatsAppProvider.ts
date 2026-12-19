export interface DApiQrCodeResult {
  sessionId: string
  status: string
  qrCode: string | null
  qrCodeImage: string | null
  qrCodeUpdatedAt: string | null
}

export interface DApiSessionResult {
  sessionId: string
  status: string
  phoneNumber: string | null
  displayName: string | null
}

export interface DApiSendMessageResult {
  messageId: string | null
  status: string
}

/** Mensagem citada (resposta). `participant` é quem enviou a mensagem citada. */
export interface DApiQuotedMessage {
  externalMessageId: string
  participantJid: string
  remoteJid: string
  text: string
}

export interface DApiContactProfile {
  phone: string | null
  contactName: string | null
  pushName: string | null
  username: string | null
  isBusiness: boolean
  isOfficial: boolean
  isOnWhatsApp: boolean
  status: string | null
  avatar: string | null
  businessProfile?: Record<string, unknown>
}

export interface IDApiWhatsAppProvider {
  createSession(input: { sessionId: string; webhookUrl: string }): Promise<void>
  reconnectSession(sessionId: string): Promise<void>
  getQrCode(sessionId: string): Promise<DApiQrCodeResult>
  getSession(sessionId: string): Promise<DApiSessionResult | null>
  disconnectSession(sessionId: string): Promise<void>
  getContactAvatar(input: { sessionId: string; phone: string }): Promise<string | null>
  getContactProfile(input: {
    sessionId: string
    phone: string
    force?: boolean
  }): Promise<DApiContactProfile>
  sendText(input: {
    sessionId: string
    to: string
    text: string
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult>
  editMessage(input: { sessionId: string; to: string; externalMessageId: string; text: string }): Promise<void>
  deleteMessage(input: {
    sessionId: string
    to: string
    externalMessageId: string
    forEveryone: boolean
  }): Promise<void>
  sendImage(input: {
    sessionId: string
    to: string
    image: string
    caption?: string
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult>
  sendAudio(input: {
    sessionId: string
    to: string
    audio: string
    ptt?: boolean
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult>
  sendVideo(input: {
    sessionId: string
    to: string
    video: string
    caption?: string
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult>
  sendDocument(input: {
    sessionId: string
    to: string
    document: string
    fileName?: string
    mimetype?: string
    caption?: string
    quoted?: DApiQuotedMessage
  }): Promise<DApiSendMessageResult>
}
