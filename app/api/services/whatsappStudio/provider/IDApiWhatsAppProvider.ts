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

export interface IDApiWhatsAppProvider {
  createSession(input: { sessionId: string; webhookUrl: string }): Promise<void>
  reconnectSession(sessionId: string): Promise<void>
  getQrCode(sessionId: string): Promise<DApiQrCodeResult>
  getSession(sessionId: string): Promise<DApiSessionResult | null>
  disconnectSession(sessionId: string): Promise<void>
  getContactAvatar(input: { sessionId: string; phone: string }): Promise<string | null>
  sendText(input: { sessionId: string; to: string; text: string }): Promise<DApiSendMessageResult>
  sendImage(input: {
    sessionId: string
    to: string
    image: string
    caption?: string
  }): Promise<DApiSendMessageResult>
  sendAudio(input: {
    sessionId: string
    to: string
    audio: string
    ptt?: boolean
  }): Promise<DApiSendMessageResult>
  sendVideo(input: {
    sessionId: string
    to: string
    video: string
    caption?: string
  }): Promise<DApiSendMessageResult>
  sendDocument(input: {
    sessionId: string
    to: string
    document: string
    fileName?: string
    mimetype?: string
    caption?: string
  }): Promise<DApiSendMessageResult>
}
