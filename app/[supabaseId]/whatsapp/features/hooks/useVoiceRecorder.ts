"use client"

import { useCallback, useEffect, useReducer, useRef, useState } from "react"
import type Recorder from "opus-recorder"
import { toast } from "@/components/smoothui/toast"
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
const TICK_MS = 250

interface UseVoiceRecorderOptions {
  /** Recebe o arquivo ao parar (inclusive na parada automática do limite de tempo). */
  onRecorded: (file: File) => void
}

export function useVoiceRecorder({ onRecorded }: UseVoiceRecorderOptions) {
  const [state, dispatch] = useReducer(voiceRecorderReducer, initialVoiceRecorderState)
  const [elapsedMs, setElapsedMs] = useState(0)
  const recorderRef = useRef<Recorder | null>(null)
  const startGuardRef = useRef(createRecordingStartGuard())
  const discardRef = useRef(false)
  const onRecordedRef = useRef(onRecorded)
  onRecordedRef.current = onRecorded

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

    dispatch({ type: "request" })
    setElapsedMs(0)
    discardRef.current = false
    try {
      const OpusRecorder = await loadOpusRecorderIfCurrent(
        () => import("opus-recorder"),
        () => startGuardRef.current.isCurrent(request),
      )
      if (!OpusRecorder) return
      const recorder = new OpusRecorder({
        encoderPath: ENCODER_PATH,
        encoderApplication: 2048,
        encoderSampleRate: 48000,
        numberOfChannels: 1,
        streamPages: false,
      })
      recorder.ondataavailable = (data) => {
        const shouldDeliver = startGuardRef.current.isCurrent(request) && !discardRef.current
        release(recorder)
        if (!shouldDeliver) return
        dispatch({ type: "finished" })
        onRecordedRef.current(buildRecordingFile(data, new Date()))
      }
      recorderRef.current = recorder
      await recorder.start()
      if (!startGuardRef.current.isCurrent(request)) return
      dispatch({ type: "started", at: Date.now() })
    } catch (error) {
      if (!startGuardRef.current.isCurrent(request)) return
      release()
      dispatch({ type: "failed" })
      toast.error(describeRecorderError(error))
    }
  }, [release])

  const stop = useCallback(() => {
    const recorder = recorderRef.current
    if (!recorder) return
    dispatch({ type: "stopping" })
    void Promise.resolve(recorder.stop()).catch((error: unknown) => {
      release(recorder)
      dispatch({ type: "failed" })
      toast.error(describeRecorderError(error))
    })
  }, [release])

  const cancel = useCallback(() => {
    const recorder = recorderRef.current
    startGuardRef.current.cancel()
    discardRef.current = true
    dispatch({ type: "cancelled" })
    setElapsedMs(0)
    if (!recorder) return
    void Promise.resolve(recorder.stop()).catch(() => undefined).finally(() => release(recorder))
  }, [release])

  useEffect(() => {
    if (state.status !== "recording" || state.startedAt === null) return
    const startedAt = state.startedAt
    const timer = setInterval(() => {
      const elapsed = Date.now() - startedAt
      setElapsedMs(elapsed)
      if (elapsed >= MAX_RECORDING_MS) stop()
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [state.status, state.startedAt, stop])

  // Sair da tela no meio da gravação descarta o áudio e solta o microfone.
  useEffect(
    () => cancelOnUnmount(recorderRef, startGuardRef, discardRef, release),
    [release],
  )

  return { status: state.status, elapsedMs, start, stop, cancel }
}

function cancelOnUnmount(
  recorderRef: React.RefObject<Recorder | null>,
  startGuardRef: React.RefObject<ReturnType<typeof createRecordingStartGuard>>,
  discardRef: React.RefObject<boolean>,
  release: (expectedRecorder?: Recorder) => void,
) {
  return () => {
    startGuardRef.current.cancel()
    discardRef.current = true
    const recorder = recorderRef.current
    if (!recorder) return
    void Promise.resolve(recorder.stop()).catch(() => undefined).finally(() => release(recorder))
  }
}
