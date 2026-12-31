"use client"

import { useCallback, useEffect, useReducer, useRef, useState } from "react"
import type Recorder from "opus-recorder"
import { toast } from "@/components/smoothui/toast"
import {
  buildAudioTrackConstraints,
  type AudioInputDeviceOption,
} from "./audioInputDevices"
import {
  MAX_RECORDING_MS,
  buildRecordingFile,
  createRecordingStartGuard,
  describeRecorderError,
  initialVoiceRecorderState,
  loadOpusRecorderIfCurrent,
  voiceRecorderReducer,
} from "./voiceRecorderState"

// Servido de `public/`: o worker traz o encoder Ogg/Opus em WASM e só carrega ao gravar.
const ENCODER_PATH = "/vendor/opus-recorder/encoderWorker.min.js"
const TICK_MS = 160
const LIVE_BAR_COUNT = 30

export interface RecordedAudioPreview {
  file: File
  url: string
  durationMs: number
  seed: string
}

interface UseVoiceRecorderOptions {
  devices?: AudioInputDeviceOption[]
  selectedDeviceId?: string | null
  onPermissionGranted?: () => void
  onPermissionDenied?: () => void
  /** Envia o áudio gravado diretamente; retorna true se enviado com sucesso. */
  onSendAudio: (file: File) => Promise<boolean>
}

export function useVoiceRecorder({
  devices = [],
  selectedDeviceId,
  onPermissionGranted,
  onPermissionDenied,
  onSendAudio,
}: UseVoiceRecorderOptions) {
  const [state, dispatch] = useReducer(voiceRecorderReducer, initialVoiceRecorderState)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [liveBars, setLiveBars] = useState<number[]>(() => Array(LIVE_BAR_COUNT).fill(0.24))
  const [preview, setPreview] = useState<RecordedAudioPreview | null>(null)

  const recorderRef = useRef<Recorder | null>(null)
  const startGuardRef = useRef(createRecordingStartGuard())
  const discardRef = useRef(false)
  const stopIntentRef = useRef<"preview" | "send">("preview")
  const elapsedMsRef = useRef(0)
  const previewRef = useRef<RecordedAudioPreview | null>(null)
  const onSendAudioRef = useRef(onSendAudio)
  const onPermissionGrantedRef = useRef(onPermissionGranted)
  const onPermissionDeniedRef = useRef(onPermissionDenied)
  const devicesRef = useRef(devices)

  onSendAudioRef.current = onSendAudio
  onPermissionGrantedRef.current = onPermissionGranted
  onPermissionDeniedRef.current = onPermissionDenied
  devicesRef.current = devices
  previewRef.current = preview

  const clearPreview = useCallback(() => {
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current.url)
      return null
    })
  }, [])

  const release = useCallback((expectedRecorder?: Recorder) => {
    const recorder = recorderRef.current
    if (expectedRecorder && recorder !== expectedRecorder) return
    recorderRef.current = null
    void recorder?.close().catch(() => undefined)
  }, [])

  const start = useCallback(async () => {
    if (recorderRef.current) return
    const request = startGuardRef.current.begin()
    if (typeof window === "undefined" || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      toast.error("Gravação de áudio exige conexão segura (HTTPS) e um navegador com microfone.")
      return
    }

    clearPreview()
    dispatch({ type: "request" })
    setElapsedMs(0)
    elapsedMsRef.current = 0
    setLiveBars(Array(LIVE_BAR_COUNT).fill(0.24))
    discardRef.current = false
    stopIntentRef.current = "preview"

    try {
      const OpusRecorder = await loadOpusRecorderIfCurrent(
        () => import("opus-recorder"),
        () => startGuardRef.current.isCurrent(request),
      )
      if (!OpusRecorder) return

      const mediaTrackConstraints = buildAudioTrackConstraints(
        selectedDeviceId,
        devicesRef.current,
      )
      const recorder = new OpusRecorder({
        encoderPath: ENCODER_PATH,
        encoderApplication: 2048,
        encoderSampleRate: 48000,
        numberOfChannels: 1,
        streamPages: false,
        mediaTrackConstraints,
      })

      recorder.ondataavailable = (data) => {
        const shouldDeliver = startGuardRef.current.isCurrent(request) && !discardRef.current
        release(recorder)
        if (!shouldDeliver) return

        const file = buildRecordingFile(data, new Date())
        if (stopIntentRef.current === "send") {
          void onSendAudioRef
            .current(file)
            .then((sent) => {
              if (sent) {
                dispatch({ type: "finished" })
                setElapsedMs(0)
              } else {
                const url = URL.createObjectURL(file)
                setPreview({
                  file,
                  url,
                  durationMs: Math.max(elapsedMsRef.current, 1000),
                  seed: file.name,
                })
                dispatch({ type: "preview_ready" })
              }
            })
            .catch(() => {
              dispatch({ type: "failed" })
            })
          return
        }

        const url = URL.createObjectURL(file)
        setPreview({
          file,
          url,
          durationMs: Math.max(elapsedMsRef.current, 1000),
          seed: file.name,
        })
        dispatch({ type: "preview_ready" })
      }

      recorderRef.current = recorder
      await recorder.start()
      if (!startGuardRef.current.isCurrent(request)) return
      onPermissionGrantedRef.current?.()
      dispatch({ type: "started", at: Date.now() })
    } catch (error) {
      if (!startGuardRef.current.isCurrent(request)) return
      release()
      dispatch({ type: "failed" })
      const name = error instanceof Error ? error.name : ""
      if (name === "NotAllowedError" || name === "SecurityError") {
        onPermissionDeniedRef.current?.()
      }
      toast.error(describeRecorderError(error))
    }
  }, [clearPreview, release, selectedDeviceId])

  const stopWithIntent = useCallback(
    (intent: "preview" | "send") => {
      const recorder = recorderRef.current
      if (!recorder) return
      stopIntentRef.current = intent
      dispatch({ type: "stopping", intent })
      void Promise.resolve(recorder.stop()).catch((error: unknown) => {
        release(recorder)
        dispatch({ type: "failed" })
        toast.error(describeRecorderError(error))
      })
    },
    [release],
  )

  const stopToPreview = useCallback(() => stopWithIntent("preview"), [stopWithIntent])
  const stopAndSend = useCallback(() => stopWithIntent("send"), [stopWithIntent])

  const sendPreview = useCallback(async () => {
    const current = previewRef.current
    if (!current || state.status !== "preview") return
    dispatch({ type: "sending_preview" })
    const sent = await onSendAudioRef.current(current.file)
    if (sent) {
      clearPreview()
      dispatch({ type: "finished" })
      setElapsedMs(0)
    } else {
      dispatch({ type: "send_failed" })
    }
  }, [clearPreview, state.status])

  const cancel = useCallback(() => {
    const recorder = recorderRef.current
    startGuardRef.current.cancel()
    discardRef.current = true
    clearPreview()
    dispatch({ type: "cancelled" })
    setElapsedMs(0)
    elapsedMsRef.current = 0
    if (!recorder) return
    void Promise.resolve(recorder.stop()).catch(() => undefined).finally(() => release(recorder))
  }, [clearPreview, release])

  useEffect(() => {
    if (state.status !== "recording" || state.startedAt === null) return
    const startedAt = state.startedAt
    const timer = setInterval(() => {
      const elapsed = Date.now() - startedAt
      elapsedMsRef.current = elapsed
      setElapsedMs(elapsed)
      setLiveBars((prev) => {
        const nextLevel = 0.28 + Math.abs(Math.sin(elapsed / 210)) * 0.56
        return [...prev.slice(1), Number(nextLevel.toFixed(2))]
      })
      if (elapsed >= MAX_RECORDING_MS) stopToPreview()
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [state.status, state.startedAt, stopToPreview])

  // Sair da tela descarta gravação/preview e revoga URL temporária.
  useEffect(() => {
    return () => {
      startGuardRef.current.cancel()
      discardRef.current = true
      if (previewRef.current) URL.revokeObjectURL(previewRef.current.url)
      const recorder = recorderRef.current
      if (!recorder) return
      void Promise.resolve(recorder.stop()).catch(() => undefined).finally(() => release(recorder))
    }
  }, [release])

  return {
    status: state.status,
    elapsedMs,
    liveBars,
    preview,
    start,
    stopToPreview,
    stopAndSend,
    sendPreview,
    cancel,
  }
}
