import { describe, expect, it } from "bun:test"
import {
  DEFAULT_AUDIO_DEVICE_ID,
  buildAudioInputOptions,
  buildAudioTrackConstraints,
  hasExposedAudioLabels,
  resolveSelectedAudioDeviceId,
} from "./audioInputDevices"

function fakeDevice(deviceId: string, label: string, kind: MediaDeviceKind = "audioinput"): MediaDeviceInfo {
  return {
    deviceId,
    groupId: "group-1",
    kind,
    label,
    toJSON: () => ({}),
  }
}

describe("audioInputDevices", () => {
  it("retorna fallback padrão quando nenhum dispositivo é listado", () => {
    const options = buildAudioInputOptions([])
    expect(options).toEqual([
      {
        deviceId: DEFAULT_AUDIO_DEVICE_ID,
        label: "Microfone padrão do sistema",
        isDefault: true,
        hasRealDeviceId: false,
      },
    ])
  })

  it("filtra apenas audioinput e pré-seleciona o default do sistema", () => {
    const options = buildAudioInputOptions([
      fakeDevice("cam-1", "Webcam", "videoinput"),
      fakeDevice("default", "Padrão - Headset USB"),
      fakeDevice("mic-2", "Microfone Realtek"),
    ])

    expect(options).toHaveLength(2)
    expect(options[0].isDefault).toBe(true)
    expect(options[0].hasRealDeviceId).toBe(false)
    expect(options[1].hasRealDeviceId).toBe(true)
    expect(resolveSelectedAudioDeviceId(options, null)).toBe("default")
  })

  it("mantém deviceId 'default' quando o navegador retorna deviceId vazio antes da permissão", () => {
    const options = buildAudioInputOptions([fakeDevice("", "")])
    expect(options[0].deviceId).toBe(DEFAULT_AUDIO_DEVICE_ID)
    expect(options[0].hasRealDeviceId).toBe(false)
    expect(buildAudioTrackConstraints(options[0].deviceId, options)).toBe(true)
  })

  it("usa constraints true para padrão/sintético e ideal para dispositivo real", () => {
    const options = buildAudioInputOptions([
      fakeDevice("default", "Padrão - Headset USB"),
      fakeDevice("mic-2", "Microfone Realtek"),
      fakeDevice("", "", "audioinput"),
    ])

    expect(buildAudioTrackConstraints("default", options)).toBe(true)
    expect(buildAudioTrackConstraints("unlabeled-2", options)).toBe(true)
    expect(buildAudioTrackConstraints("inexistente", options)).toBe(true)
    expect(buildAudioTrackConstraints("mic-2", options)).toEqual({
      deviceId: { ideal: "mic-2" },
    })
  })

  it("detecta quando o navegador já expôs rótulos de áudio", () => {
    expect(hasExposedAudioLabels([fakeDevice("", "")])).toBe(false)
    expect(hasExposedAudioLabels([fakeDevice("cam-1", "Webcam", "videoinput")])).toBe(false)
    expect(hasExposedAudioLabels([fakeDevice("mic-1", "Headset USB")])).toBe(true)
  })

  it("faz fallback para default quando o dispositivo salvo foi desconectado", () => {
    const options = buildAudioInputOptions([
      fakeDevice("default", "Padrão - Microfone Integrado"),
      fakeDevice("mic-2", "Outro Microfone"),
    ])

    expect(resolveSelectedAudioDeviceId(options, "mic-desconectado")).toBe("default")
    expect(resolveSelectedAudioDeviceId(options, "mic-2")).toBe("mic-2")
  })

  it("atribui rótulos legíveis quando o navegador ainda oculta labels antes da permissão", () => {
    const options = buildAudioInputOptions([
      fakeDevice("default", ""),
      fakeDevice("mic-2", ""),
    ])

    expect(options[0].label).toBe("Microfone padrão do sistema")
    expect(options[1].label).toBe("Microfone 1")
  })
})
