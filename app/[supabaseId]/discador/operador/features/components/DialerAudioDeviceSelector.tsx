"use client"

import { useCallback, useEffect, useState } from "react"
import { Headphones, Mic, SlidersHorizontal, Volume2 } from "lucide-react"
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

const MIC_STORAGE_KEY = "dialer:preferred-mic-device"
const SPEAKER_STORAGE_KEY = "dialer:preferred-speaker-device"

interface MediaDeviceOption {
  readonly deviceId: string
  readonly label: string
}

interface DialerAudioDeviceSelectorProps {
  readonly onDevicesChange?: (devices: {
    readonly micDeviceId: string | null
    readonly speakerDeviceId: string | null
  }) => void
}

export function DialerAudioDeviceSelector({ onDevicesChange }: DialerAudioDeviceSelectorProps) {
  const [open, setOpen] = useState(false)
  const [mics, setMics] = useState<MediaDeviceOption[]>([])
  const [speakers, setSpeakers] = useState<MediaDeviceOption[]>([])
  const [selectedMic, setSelectedMic] = useState<string>("default")
  const [selectedSpeaker, setSelectedSpeaker] = useState<string>("default")

  const loadDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      const micList = devices
        .filter((d) => d.kind === "audioinput")
        .map((d, idx) => ({
          deviceId: d.deviceId || `mic-${idx}`,
          label: d.label || `Microfone ${idx + 1}`,
        }))
      const speakerList = devices
        .filter((d) => d.kind === "audiooutput")
        .map((d, idx) => ({
          deviceId: d.deviceId || `spk-${idx}`,
          label: d.label || `Saída de áudio ${idx + 1}`,
        }))
      setMics(micList)
      setSpeakers(speakerList)
    } catch {
      // Navegador pode restringir enumeração antes da permissão de microfone
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    const savedMic = window.localStorage.getItem(MIC_STORAGE_KEY)
    const savedSpeaker = window.localStorage.getItem(SPEAKER_STORAGE_KEY)
    if (savedMic) setSelectedMic(savedMic)
    if (savedSpeaker) setSelectedSpeaker(savedSpeaker)
    void loadDevices()
  }, [loadDevices])

  const handleMicChange = (value: string) => {
    setSelectedMic(value)
    const normalized = value === "default" ? null : value
    if (typeof window !== "undefined") {
      if (normalized) window.localStorage.setItem(MIC_STORAGE_KEY, normalized)
      else window.localStorage.removeItem(MIC_STORAGE_KEY)
    }
    onDevicesChange?.({
      micDeviceId: normalized,
      speakerDeviceId: selectedSpeaker === "default" ? null : selectedSpeaker,
    })
  }

  const handleSpeakerChange = (value: string) => {
    setSelectedSpeaker(value)
    const normalized = value === "default" ? null : value
    if (typeof window !== "undefined") {
      if (normalized) window.localStorage.setItem(SPEAKER_STORAGE_KEY, normalized)
      else window.localStorage.removeItem(SPEAKER_STORAGE_KEY)
    }
    onDevicesChange?.({
      micDeviceId: selectedMic === "default" ? null : selectedMic,
      speakerDeviceId: normalized,
    })
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (nextOpen) void loadDevices()
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 gap-2"
          aria-label="Selecionar microfone e saída de áudio"
        >
          <SlidersHorizontal className="size-4" />
          <span className="hidden sm:inline">Áudio e Microfone</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 flex flex-col gap-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Headphones className="size-4 text-primary" />
          <span>Dispositivos de áudio</span>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dialer-mic-select" className="flex items-center gap-1.5 text-xs">
            <Mic className="size-3.5 text-muted-foreground" />
            Microfone de entrada
          </Label>
          <Select value={selectedMic} onValueChange={handleMicChange}>
            <SelectTrigger id="dialer-mic-select" className="min-h-11">
              <SelectValue placeholder="Padrão do sistema" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Padrão do sistema</SelectItem>
              {mics.map((mic) => (
                <SelectItem key={mic.deviceId} value={mic.deviceId}>
                  {mic.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dialer-speaker-select" className="flex items-center gap-1.5 text-xs">
            <Volume2 className="size-3.5 text-muted-foreground" />
            Saída de áudio / Fone
          </Label>
          <Select value={selectedSpeaker} onValueChange={handleSpeakerChange}>
            <SelectTrigger id="dialer-speaker-select" className="min-h-11">
              <SelectValue placeholder="Padrão do sistema" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Padrão do sistema</SelectItem>
              {speakers.map((speaker) => (
                <SelectItem key={speaker.deviceId} value={speaker.deviceId}>
                  {speaker.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </PopoverContent>
    </Popover>
  )
}
