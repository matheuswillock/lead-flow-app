export type WhisperEffortLevel = "low" | "medium" | "high" | "max"

export const DEFAULT_WHISPER_EFFORT: WhisperEffortLevel = "high"

export interface WhisperEffortParams {
  beamSize: number
  temperature: string
  vadFilter: string
}

const WHISPER_EFFORT_PARAMS: Record<WhisperEffortLevel, WhisperEffortParams> = {
  low: { beamSize: 1, temperature: "0", vadFilter: "true" },
  medium: { beamSize: 3, temperature: "0", vadFilter: "true" },
  high: { beamSize: 5, temperature: "0", vadFilter: "true" },
  max: { beamSize: 8, temperature: "0", vadFilter: "true" },
}

export const WHISPER_EFFORT_OPTIONS: Array<{
  value: WhisperEffortLevel
  label: string
  description: string
}> = [
  { value: "low", label: "Baixo (rápido)", description: "Beam 1 • menor latência e uso de CPU" },
  { value: "medium", label: "Médio (equilibrado)", description: "Beam 3 • bom equilíbrio" },
  { value: "high", label: "Alto (preciso)", description: "Beam 5 • padrão recomendado" },
  { value: "max", label: "Máximo (qualidade máxima)", description: "Beam 8 • maior custo de CPU" },
]

export const WHISPER_MODEL_OPTIONS: Array<{
  value: string
  label: string
}> = [
  { value: "Systran/faster-whisper-tiny", label: "Tiny — ultra rápido (menor precisão)" },
  { value: "Systran/faster-whisper-base", label: "Base — rápido (áudio limpo)" },
  { value: "Systran/faster-whisper-small", label: "Small — equilibrado (recomendado)" },
  { value: "Systran/faster-whisper-medium", label: "Medium — alta precisão (mais CPU/RAM)" },
  { value: "Systran/faster-whisper-large-v3", label: "Large v3 — máxima precisão (lento em CPU)" },
  {
    value: "Systran/faster-whisper-large-v3-turbo",
    label: "Large v3 Turbo — rápido e preciso",
  },
]

export function isWhisperEffortLevel(value: unknown): value is WhisperEffortLevel {
  return value === "low" || value === "medium" || value === "high" || value === "max"
}

export function resolveWhisperEffortLevel(value: unknown): WhisperEffortLevel {
  return isWhisperEffortLevel(value) ? value : DEFAULT_WHISPER_EFFORT
}

export function resolveWhisperEffortParams(value: unknown): WhisperEffortParams {
  return WHISPER_EFFORT_PARAMS[resolveWhisperEffortLevel(value)]
}
