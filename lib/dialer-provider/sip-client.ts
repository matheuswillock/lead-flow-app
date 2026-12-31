import type { DialerSipRegistrationConfig } from "./contracts"

export type DialerAudioStatus =
  | "disconnected"
  | "connecting"
  | "registered"
  | "in_call"
  | "mic_denied"
  | "error"

export interface DialerWebphoneState {
  readonly status: DialerAudioStatus
  readonly muted: boolean
  readonly message: string | null
}

export interface DialerAudioDevicePreferences {
  readonly micDeviceId?: string | null
  readonly speakerDeviceId?: string | null
}

export interface IDialerWebphoneClient {
  connect(config: DialerSipRegistrationConfig, devices?: DialerAudioDevicePreferences): Promise<void>
  setAudioDevices(devices: DialerAudioDevicePreferences): Promise<void>
  disconnect(): void
  setMuted(muted: boolean): void
  sendDtmf(digit: string): void
  subscribe(listener: (state: DialerWebphoneState) => void): () => void
}

interface JsSipSessionLike {
  on(event: string, listener: (arg?: unknown) => void): void
  answer(options: { mediaConstraints: { audio: boolean; video: boolean } }): void
  mute(): void
  unmute(): void
  sendDTMF(digit: string, options?: { duration?: number; interToneGap?: number }): void
  terminate(): void
  isEstablished?: () => boolean
  connection?: RTCPeerConnection
}

interface JsSipUaLike {
  on(event: string, listener: (arg: unknown) => void): void
  start(): void
  stop(): void
  register(): void
  isConnected(): boolean
  isRegistered(): boolean
}

export class JsSipWebphoneClient implements IDialerWebphoneClient {
  private ua: JsSipUaLike | null = null
  private session: JsSipSessionLike | null = null
  private audioEl: HTMLAudioElement | null = null
  private micDeviceId: string | null = null
  private speakerDeviceId: string | null = null
  private state: DialerWebphoneState = {
    status: "disconnected",
    muted: false,
    message: null,
  }
  private readonly listeners = new Set<(state: DialerWebphoneState) => void>()

  subscribe(listener: (state: DialerWebphoneState) => void): () => void {
    this.listeners.add(listener)
    listener(this.state)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(partial: Partial<DialerWebphoneState>): void {
    this.state = { ...this.state, ...partial }
    for (const listener of this.listeners) {
      listener(this.state)
    }
  }

  async setAudioDevices(devices: DialerAudioDevicePreferences): Promise<void> {
    if (devices.micDeviceId !== undefined) {
      this.micDeviceId = devices.micDeviceId ?? null
    }
    if (devices.speakerDeviceId !== undefined) {
      this.speakerDeviceId = devices.speakerDeviceId ?? null
      const audioElWithSink = this.audioEl as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null
      if (audioElWithSink?.setSinkId && this.speakerDeviceId) {
        await audioElWithSink.setSinkId(this.speakerDeviceId).catch(() => undefined)
      }
    }
  }

  async connect(
    config: DialerSipRegistrationConfig,
    devices?: DialerAudioDevicePreferences,
  ): Promise<void> {
    if (typeof window === "undefined") return
    this.disconnect()
    if (devices) {
      await this.setAudioDevices(devices)
    }
    this.emit({ status: "connecting", muted: false, message: "Conectando áudio do ramal..." })

    try {
      const audioConstraint: boolean | MediaTrackConstraints = this.micDeviceId
        ? { deviceId: { exact: this.micDeviceId } }
        : true
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint })
      stream.getTracks().forEach((track) => track.stop())
    } catch {
      this.emit({
        status: "mic_denied",
        message: "Permita o acesso ao microfone para utilizar a discadora.",
      })
      return
    }

    const jssipModule = (await import("jssip")) as unknown as {
      default?: {
        WebSocketInterface: new (url: string) => unknown
        UA: new (cfg: Record<string, unknown>) => JsSipUaLike
      }
      WebSocketInterface?: new (url: string) => unknown
      UA?: new (cfg: Record<string, unknown>) => JsSipUaLike
    }
    const JsSIP = jssipModule.default ?? jssipModule
    if (!JsSIP.WebSocketInterface || !JsSIP.UA) {
      this.emit({ status: "error", message: "Cliente de áudio indisponível neste navegador." })
      return
    }

    if (!this.audioEl) {
      this.audioEl = document.createElement("audio")
      this.audioEl.autoplay = true
    }

    const socket = new JsSIP.WebSocketInterface(config.wssUrl)
    const ua = new JsSIP.UA({
      sockets: [socket],
      uri: config.sipUri,
      password: config.extensionPassword,
      register: true,
      register_expires: config.registerExpiresSeconds,
      session_timers: config.sessionTimers,
      no_answer_timeout: config.noAnswerTimeoutSeconds,
    })

    ua.on("registered", () => {
      this.emit({ status: "registered", message: null })
    })

    ua.on("unregistered", () => {
      this.emit({ status: "connecting", message: "Reconectando ramal de áudio..." })
    })

    ua.on("disconnected", () => {
      if (this.state.status !== "disconnected") {
        this.emit({ status: "connecting", message: "Conexão de áudio interrompida." })
      }
    })

    ua.on("registrationFailed", () => {
      this.emit({ status: "error", message: "Não foi possível registrar o ramal de áudio." })
    })

    ua.on("newRTCSession", (rawEvent: unknown) => {
      const event = rawEvent as { session?: JsSipSessionLike }
      const session = event?.session
      if (!session) return

      this.session = session
      session.on("accepted", () => {
        this.emit({ status: "in_call", muted: false, message: null })
      })
      session.on("peerconnection", (pcEvent: unknown) => {
        const pc = (pcEvent as { peerconnection?: RTCPeerConnection })?.peerconnection
        if (!pc) return
        pc.addEventListener("track", (trackEvent) => {
          if (this.audioEl && trackEvent.streams[0]) {
            this.audioEl.srcObject = trackEvent.streams[0]
            void this.audioEl.play().catch(() => null)
          }
        })
      })
      session.on("ended", () => {
        this.session = null
        this.emit({ status: "registered", muted: false, message: null })
      })
      session.on("failed", () => {
        this.session = null
        this.emit({ status: "registered", muted: false, message: null })
      })
      session.on("muted", () => this.emit({ muted: true }))
      session.on("unmuted", () => this.emit({ muted: false }))

      session.answer({ mediaConstraints: { audio: true, video: false } })
    })

    this.ua = ua
    ua.start()
  }

  setMuted(muted: boolean): void {
    if (!this.session) return
    if (muted) {
      this.session.mute()
    } else {
      this.session.unmute()
    }
    this.emit({ muted })
  }

  sendDtmf(digit: string): void {
    if (!this.session) return
    this.session.sendDTMF(digit, { duration: 100, interToneGap: 70 })
  }

  disconnect(): void {
    if (this.session) {
      try {
        if (this.session.isEstablished?.()) {
          this.session.terminate()
        }
      } catch {
        // Ignore termination cleanup errors
      }
      this.session = null
    }
    if (this.ua) {
      try {
        this.ua.stop()
      } catch {
        // Ignore stop cleanup errors
      }
      this.ua = null
    }
    if (this.audioEl) {
      this.audioEl.srcObject = null
    }
    this.emit({ status: "disconnected", muted: false, message: null })
  }
}
