export type MicrophonePermissionState = "granted" | "prompt" | "denied" | "unknown"

export interface AudioInputDeviceOption {
  deviceId: string
  label: string
  isDefault: boolean
  hasRealDeviceId: boolean
}

export const DEFAULT_AUDIO_DEVICE_ID = "default"
export const AUDIO_INPUT_STORAGE_KEY = "whatsapp-studio:audio-input-device-id"

/**
 * Normaliza dispositivos `audioinput` do navegador, garantindo o item padrão pré-selecionável
 * mesmo antes de o usuário conceder permissão ao microfone (quando `label` e `deviceId` vêm vazios).
 */
export function buildAudioInputOptions(devices: MediaDeviceInfo[]): AudioInputDeviceOption[] {
  const inputs = devices.filter((device) => device.kind === "audioinput")
  if (inputs.length === 0) {
    return [
      {
        deviceId: DEFAULT_AUDIO_DEVICE_ID,
        label: "Microfone padrão do sistema",
        isDefault: true,
        hasRealDeviceId: false,
      },
    ]
  }

  const hasExplicitDefault = inputs.some((d) => d.deviceId === DEFAULT_AUDIO_DEVICE_ID)
  let fallbackIndex = 1

  return inputs.map((device, index) => {
    const isDefault =
      device.deviceId === DEFAULT_AUDIO_DEVICE_ID || (index === 0 && !hasExplicitDefault)
    const rawId = device.deviceId.trim()
    const hasRealDeviceId = rawId.length > 0 && rawId !== DEFAULT_AUDIO_DEVICE_ID
    const rawLabel = device.label.trim()
    const label = rawLabel
      ? rawLabel
      : isDefault
        ? "Microfone padrão do sistema"
        : `Microfone ${fallbackIndex++}`

    const deviceId = rawId || (isDefault ? DEFAULT_AUDIO_DEVICE_ID : `unlabeled-${index}`)

    return {
      deviceId,
      label,
      isDefault,
      hasRealDeviceId,
    }
  })
}

export function hasExposedAudioLabels(devices: MediaDeviceInfo[]): boolean {
  return devices.some((device) => device.kind === "audioinput" && device.label.trim().length > 0)
}

/**
 * Constrói constraints seguras para `getUserMedia`: nunca envia IDs sintéticos ou
 * expirados com `exact`, evitando `OverconstrainedError` ("Nenhum microfone encontrado").
 */
export function buildAudioTrackConstraints(
  selectedDeviceId: string | null | undefined,
  options: AudioInputDeviceOption[],
): boolean | MediaTrackConstraints {
  if (!selectedDeviceId || selectedDeviceId === DEFAULT_AUDIO_DEVICE_ID) {
    return true
  }
  const match = options.find((option) => option.deviceId === selectedDeviceId)
  if (!match || !match.hasRealDeviceId) {
    return true
  }
  return { deviceId: { ideal: match.deviceId } }
}

export function resolveSelectedAudioDeviceId(
  options: AudioInputDeviceOption[],
  preferredId: string | null | undefined,
): string {
  if (preferredId && options.some((option) => option.deviceId === preferredId)) {
    return preferredId
  }
  return (
    options.find((option) => option.isDefault)?.deviceId ??
    options[0]?.deviceId ??
    DEFAULT_AUDIO_DEVICE_ID
  )
}
