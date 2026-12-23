"use client"

import { useCallback, useEffect, useState } from "react"
import {
  AUDIO_INPUT_STORAGE_KEY,
  DEFAULT_AUDIO_DEVICE_ID,
  buildAudioInputOptions,
  resolveSelectedAudioDeviceId,
  type AudioInputDeviceOption,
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
    } catch {
      // Mantém a opção padrão caso o navegador bloqueie enumerateDevices.
    }
  }, [])

  const selectDevice = useCallback((deviceId: string) => {
    setSelectedDeviceIdState(deviceId)
    writeStoredDeviceId(deviceId)
  }, [])

  useEffect(() => {
    void refreshDevices()
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.addEventListener) {
      return
    }
    const handleChange = () => {
      void refreshDevices()
    }
    navigator.mediaDevices.addEventListener("devicechange", handleChange)
    return () => {
      navigator.mediaDevices.removeEventListener("devicechange", handleChange)
    }
  }, [refreshDevices])

  return {
    devices,
    selectedDeviceId,
    selectDevice,
    refreshDevices,
  }
}
