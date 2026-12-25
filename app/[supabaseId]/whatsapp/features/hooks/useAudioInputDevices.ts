"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "@/components/smoothui/toast"
import {
  AUDIO_INPUT_STORAGE_KEY,
  DEFAULT_AUDIO_DEVICE_ID,
  buildAudioInputOptions,
  hasExposedAudioLabels,
  resolveSelectedAudioDeviceId,
  type AudioInputDeviceOption,
  type MicrophonePermissionState,
} from "./audioInputDevices"

function readStoredDeviceId(): string | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage.getItem(AUDIO_INPUT_STORAGE_KEY)
  } catch {
    return null
  }
}

function writeStoredDeviceId(deviceId: string) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(AUDIO_INPUT_STORAGE_KEY, deviceId)
  } catch {
    // Ignora falha de storage em modo privado.
  }
}

export function useAudioInputDevices() {
  const [devices, setDevices] = useState<AudioInputDeviceOption[]>(() =>
    buildAudioInputOptions([]),
  )
  const [selectedDeviceId, setSelectedDeviceIdState] = useState<string>(
    () => readStoredDeviceId() ?? DEFAULT_AUDIO_DEVICE_ID,
  )
  const [permissionState, setPermissionState] = useState<MicrophonePermissionState>("unknown")
  const [isRequestingPermission, setIsRequestingPermission] = useState(false)

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) {
      return
    }
    try {
      const list = await navigator.mediaDevices.enumerateDevices()
      const options = buildAudioInputOptions(list)
      setDevices(options)
      setSelectedDeviceIdState((current) =>
        resolveSelectedAudioDeviceId(options, readStoredDeviceId() ?? current),
      )
      if (hasExposedAudioLabels(list)) {
        setPermissionState("granted")
      }
    } catch {
      // Mantém a opção padrão caso o navegador bloqueie enumerateDevices.
    }
  }, [])

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      toast.error("Gravação de áudio exige conexão segura (HTTPS) e um navegador com microfone.")
      return false
    }

    setIsRequestingPermission(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((track) => track.stop())
      setPermissionState("granted")
      await refreshDevices()
      return true
    } catch (error) {
      const name = error instanceof Error ? error.name : ""
      if (name === "NotAllowedError" || name === "SecurityError") {
        setPermissionState("denied")
        toast.error("Permita o acesso ao microfone no navegador para listar e gravar áudio.")
      } else if (name === "NotFoundError" || name === "OverconstrainedError") {
        toast.error("Nenhum microfone encontrado neste dispositivo.")
      } else {
        toast.error("Não foi possível acessar o microfone.")
      }
      return false
    } finally {
      setIsRequestingPermission(false)
    }
  }, [refreshDevices])

  const markPermissionGranted = useCallback(() => {
    setPermissionState("granted")
    void refreshDevices()
  }, [refreshDevices])

  const markPermissionDenied = useCallback(() => {
    setPermissionState("denied")
  }, [])

  const selectDevice = useCallback((deviceId: string) => {
    setSelectedDeviceIdState(deviceId)
    writeStoredDeviceId(deviceId)
  }, [])

  useEffect(() => {
    void refreshDevices()

    let permissionStatus: PermissionStatus | null = null
    let cancelled = false

    const syncPermission = async () => {
      if (typeof navigator === "undefined" || !navigator.permissions?.query) return
      try {
        const status = await navigator.permissions.query({ name: "microphone" as PermissionName })
        if (cancelled) return
        permissionStatus = status
        setPermissionState(status.state)
        if (status.state === "granted") {
          void refreshDevices()
        }
        status.onchange = () => {
          setPermissionState(status.state)
          if (status.state === "granted") {
            void refreshDevices()
          }
        }
      } catch {
        // Alguns navegadores (ex.: Safari) não suportam query("microphone").
      }
    }

    void syncPermission()

    const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined
    const handleChange = () => {
      void refreshDevices()
    }
    mediaDevices?.addEventListener?.("devicechange", handleChange)

    return () => {
      cancelled = true
      if (permissionStatus) {
        permissionStatus.onchange = null
      }
      mediaDevices?.removeEventListener?.("devicechange", handleChange)
    }
  }, [refreshDevices])

  return {
    devices,
    selectedDeviceId,
    permissionState,
    isRequestingPermission,
    selectDevice,
    refreshDevices,
    requestPermission,
    markPermissionGranted,
    markPermissionDenied,
  }
}
