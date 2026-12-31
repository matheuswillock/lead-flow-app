"use client"

import { useCallback, useEffect, useState } from "react"
import { useLocalParticipant, useRoomContext } from "@livekit/components-react"
import { LocalVideoTrack, Track } from "livekit-client"
import { SlidersHorizontal } from "lucide-react"
import { Button } from "@/components/reui/button"
import { Label } from "@/components/reui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/reui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/reui/tooltip"
import { toast } from "@/components/smoothui/toast"
import {
  isCameraQualitySupported,
  STUDIO_MEET_CAMERA_QUALITY_OPTIONS,
  type StudioMeetCameraQualityKey,
} from "@/lib/studio-meet/recording-config"

const STORAGE_KEYS = {
  quality: "studio-meet:camera-quality",
  audioIn: "studio-meet:audio-input-device",
  audioOut: "studio-meet:audio-output-device",
  videoIn: "studio-meet:video-input-device",
} as const

function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Ignora falha em modo privado.
  }
}

export function StudioMeetDeviceSettingsPopover() {
  const room = useRoomContext()
  const { localParticipant } = useLocalParticipant()

  const [open, setOpen] = useState(false)
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([])
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([])
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([])

  const [selectedAudioIn, setSelectedAudioIn] = useState<string>(
    () => readStorage(STORAGE_KEYS.audioIn) ?? "default",
  )
  const [selectedAudioOut, setSelectedAudioOut] = useState<string>(
    () => readStorage(STORAGE_KEYS.audioOut) ?? "default",
  )
  const [selectedVideoIn, setSelectedVideoIn] = useState<string>(
    () => readStorage(STORAGE_KEYS.videoIn) ?? "default",
  )
  const [selectedQuality, setSelectedQuality] = useState<StudioMeetCameraQualityKey>(() => {
    const stored = readStorage(STORAGE_KEYS.quality)
    return stored === "1080p" || stored === "540p" || stored === "360p" ? stored : "720p"
  })

  const [maxCapHeight, setMaxCapHeight] = useState<number | null>(null)
  const [maxCapWidth, setMaxCapWidth] = useState<number | null>(null)

  const refreshDevicesAndCapabilities = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.enumerateDevices) {
      try {
        const list = await navigator.mediaDevices.enumerateDevices()
        setAudioInputs(list.filter((d) => d.kind === "audioinput" && d.deviceId))
        setAudioOutputs(list.filter((d) => d.kind === "audiooutput" && d.deviceId))
        setVideoInputs(list.filter((d) => d.kind === "videoinput" && d.deviceId))
      } catch {
        // Mantém lista atual se bloqueada.
      }
    }

    const camTrack = localParticipant.getTrackPublication(Track.Source.Camera)?.track
    if (camTrack instanceof LocalVideoTrack) {
      const caps = camTrack.mediaStreamTrack?.getCapabilities?.()
      if (caps) {
        setMaxCapHeight(typeof caps.height?.max === "number" ? caps.height.max : null)
        setMaxCapWidth(typeof caps.width?.max === "number" ? caps.width.max : null)
      }
    }
  }, [localParticipant])

  useEffect(() => {
    void refreshDevicesAndCapabilities()
    const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined
    if (!mediaDevices?.addEventListener) return
    const handler = () => void refreshDevicesAndCapabilities()
    mediaDevices.addEventListener("devicechange", handler)
    return () => mediaDevices.removeEventListener("devicechange", handler)
  }, [refreshDevicesAndCapabilities])

  const handleQualityChange = async (key: StudioMeetCameraQualityKey) => {
    const option = STUDIO_MEET_CAMERA_QUALITY_OPTIONS.find((o) => o.key === key)
    if (!option) return
    if (!isCameraQualitySupported(option, maxCapHeight, maxCapWidth)) {
      toast.error("Sua câmera não suporta esta resolução.")
      return
    }

    setSelectedQuality(key)
    writeStorage(STORAGE_KEYS.quality, key)

    const camTrack = localParticipant.getTrackPublication(Track.Source.Camera)?.track
    if (camTrack instanceof LocalVideoTrack) {
      try {
        await camTrack.restartTrack({
          resolution: {
            width: option.width,
            height: option.height,
            frameRate: option.frameRate,
          },
          ...(selectedVideoIn !== "default" ? { deviceId: selectedVideoIn } : {}),
        })
        toast.success(`Qualidade da câmera ajustada para ${option.label}.`)
      } catch {
        toast.error("Não foi possível aplicar a resolução na câmera atual.")
      }
    }
  }

  const handleDeviceSwitch = async (
    kind: "audioinput" | "audiooutput" | "videoinput",
    deviceId: string,
  ) => {
    if (kind === "audioinput") {
      setSelectedAudioIn(deviceId)
      writeStorage(STORAGE_KEYS.audioIn, deviceId)
    } else if (kind === "audiooutput") {
      setSelectedAudioOut(deviceId)
      writeStorage(STORAGE_KEYS.audioOut, deviceId)
    } else {
      setSelectedVideoIn(deviceId)
      writeStorage(STORAGE_KEYS.videoIn, deviceId)
    }

    try {
      await room.switchActiveDevice(kind, deviceId)
      if (kind === "videoinput") {
        setTimeout(() => void refreshDevicesAndCapabilities(), 400)
      }
    } catch {
      toast.error("Não foi possível trocar o dispositivo selecionado.")
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (nextOpen) void refreshDevicesAndCapabilities()
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="secondary"
              aria-label="Configurações de áudio, microfone e qualidade do vídeo"
              data-testid="studio-meet-device-settings-trigger"
              className="size-11 rounded-full bg-zinc-700/80 text-zinc-100 hover:bg-zinc-600"
            >
              <SlidersHorizontal className="size-5" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Áudio, microfone e qualidade do vídeo</TooltipContent>
      </Tooltip>

      <PopoverContent
        align="center"
        side="top"
        className="w-80 space-y-4 border-zinc-800 bg-[#202124] p-4 text-zinc-100"
      >
        <div className="space-y-1">
          <p className="text-sm font-semibold">Áudio e Vídeo</p>
          <p className="text-xs text-zinc-400">
            Selecione seus dispositivos e a resolução máxima suportada pela câmera.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-zinc-300">Qualidade do vídeo (câmera)</Label>
          <Select
            value={selectedQuality}
            onValueChange={(value) => void handleQualityChange(value as StudioMeetCameraQualityKey)}
          >
            <SelectTrigger
              data-testid="studio-meet-video-quality-select"
              className="border-zinc-700 bg-zinc-900 text-xs text-zinc-100"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STUDIO_MEET_CAMERA_QUALITY_OPTIONS.map((option) => {
                const supported = isCameraQualitySupported(option, maxCapHeight, maxCapWidth)
                return (
                  <SelectItem key={option.key} value={option.key} disabled={!supported}>
                    {option.label}
                    {!supported ? " (não suportado pela câmera)" : ""}
                  </SelectItem>
                )
              })}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-zinc-300">Microfone</Label>
          <Select
            value={selectedAudioIn}
            onValueChange={(value) => void handleDeviceSwitch("audioinput", value)}
          >
            <SelectTrigger className="border-zinc-700 bg-zinc-900 text-xs text-zinc-100">
              <SelectValue placeholder="Microfone padrão" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Microfone padrão do sistema</SelectItem>
              {audioInputs.map((device, index) => (
                <SelectItem key={device.deviceId} value={device.deviceId}>
                  {device.label || `Microfone ${index + 1}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-zinc-300">Saída de áudio</Label>
          <Select
            value={selectedAudioOut}
            onValueChange={(value) => void handleDeviceSwitch("audiooutput", value)}
          >
            <SelectTrigger className="border-zinc-700 bg-zinc-900 text-xs text-zinc-100">
              <SelectValue placeholder="Saída padrão" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Saída padrão do sistema</SelectItem>
              {audioOutputs.map((device, index) => (
                <SelectItem key={device.deviceId} value={device.deviceId}>
                  {device.label || `Alto-falante ${index + 1}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-zinc-300">Câmera</Label>
          <Select
            value={selectedVideoIn}
            onValueChange={(value) => void handleDeviceSwitch("videoinput", value)}
          >
            <SelectTrigger className="border-zinc-700 bg-zinc-900 text-xs text-zinc-100">
              <SelectValue placeholder="Câmera padrão" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Câmera padrão do sistema</SelectItem>
              {videoInputs.map((device, index) => (
                <SelectItem key={device.deviceId} value={device.deviceId}>
                  {device.label || `Câmera ${index + 1}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </PopoverContent>
    </Popover>
  )
}
