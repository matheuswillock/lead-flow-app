export type VoiceRecorderStatus =
  | "idle"
  | "requesting"
  | "recording"
  | "processing"
  | "preview"
  | "sending"

export interface VoiceRecorderState {
  status: VoiceRecorderStatus
  startedAt: number | null
  stopIntent: "preview" | "send" | null
}

export type VoiceRecorderAction =
  | { type: "request" }
  | { type: "started"; at: number }
  | { type: "stopping"; intent: "preview" | "send" }
  | { type: "preview_ready" }
  | { type: "sending_preview" }
  | { type: "send_failed" }
  | { type: "finished" }
  | { type: "failed" }
  | { type: "cancelled" }

/** Teto de uma gravação: bem abaixo do limite de 16 MB do upload em ogg/opus de voz. */
export const MAX_RECORDING_MS = 15 * 60 * 1000

export const initialVoiceRecorderState: VoiceRecorderState = {
  status: "idle",
  startedAt: null,
  stopIntent: null,
}

export async function loadOpusRecorderIfCurrent(
  load: () => Promise<typeof import("opus-recorder")>,
  isCurrent: () => boolean,
) {
  const recorderModule = await load()
  return isCurrent() ? recorderModule.default : null
}

export function createRecordingStartGuard() {
  let generation = 0
  return {
    begin: () => ++generation,
    cancel: () => {
      generation += 1
    },
    isCurrent: (request: number) => request === generation,
  }
}

export function voiceRecorderReducer(
  state: VoiceRecorderState,
  action: VoiceRecorderAction,
): VoiceRecorderState {
  switch (action.type) {
    case "request":
      return state.status === "idle" || state.status === "preview"
        ? { status: "requesting", startedAt: null, stopIntent: null }
        : state
    case "started":
      return state.status === "requesting"
        ? { status: "recording", startedAt: action.at, stopIntent: null }
        : state
    case "stopping":
      return state.status === "recording"
        ? { ...state, status: "processing", stopIntent: action.intent }
        : state
    case "preview_ready":
      return state.status === "processing"
        ? { status: "preview", startedAt: null, stopIntent: null }
        : state
    case "sending_preview":
      return state.status === "preview"
        ? { status: "sending", startedAt: null, stopIntent: null }
        : state
    case "send_failed":
      return state.status === "sending"
        ? { status: "preview", startedAt: null, stopIntent: null }
        : initialVoiceRecorderState
    case "finished":
    case "failed":
    case "cancelled":
      return initialVoiceRecorderState
  }
}

export function formatRecordingTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, "0")}`
}

export function describeRecorderError(error: unknown): string {
  const name = error instanceof Error ? error.name : ""
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Permita o acesso ao microfone no navegador para gravar áudio."
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "Nenhum microfone encontrado neste dispositivo."
  }
  if (name === "NotReadableError") {
    return "O microfone está em uso por outro aplicativo."
  }
  return "Não foi possível gravar o áudio. Tente novamente."
}

/** `audio/ogg` sem parâmetro de codec: a allowlist do upload compara o MIME exato. */
export function buildRecordingFile(data: Uint8Array, now: Date): File {
  const stamp = now.toISOString().replace(/[:.]/g, "-")
  const bytes = new Uint8Array(data.byteLength)
  bytes.set(data)
  return new File([bytes.buffer], `audio-${stamp}.ogg`, { type: "audio/ogg" })
}
