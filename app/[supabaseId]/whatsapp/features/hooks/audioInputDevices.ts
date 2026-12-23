export interface AudioInputDeviceOption {
  deviceId: string
  label: string
  isDefault: boolean
}

export const DEFAULT_AUDIO_DEVICE_ID = "default"
export const AUDIO_INPUT_STORAGE_KEY = "whatsapp-studio:audio-input-device-id"

/**
 * Normaliza dispositivos `audioinput` do navegador, garantindo o item padrão pré-selecionável
 * mesmo antes de o usuário conceder permissão ao microfone (quando `label` ainda vem vazio).
 */
export function buildAudioInputOptions(devices: MediaDeviceInfo[]): AudioInputDeviceOption[] {
  const inputs = devices.filter((device) => device.kind === "audioinput")
  if (inputs.length === 0) {
    return [{ deviceId: DEFAULT_AUDIO_DEVICE_ID, label: "Microfone padrão do sistema", isDefault: true }]
  }

  let fallbackIndex = 1
  return inputs.map((device, index) => {
    const isDefault = device.deviceId === DEFAULT_AUDIO_DEVICE_ID || (index === 0 && !inputs.some((d) => d.deviceId === DEFAULT_AUDIO_DEVICE_ID))
    const rawLabel = device.label.trim()
    const label = rawLabel
      ? rawLabel
      : isDefault
        ? "Microfone padrão do sistema"
        : `Microfone ${fallbackIndex++}`

    return {
      deviceId: device.deviceId || `${DEFAULT_AUDIO_DEVICE_ID}-${index}`,
      label,
      isDefault,
    }
  })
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
