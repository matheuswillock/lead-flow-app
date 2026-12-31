"use client"

import { API_CLIENT_BASE } from "@/lib/route-map"
import {
  STUDIO_MEET_DEFAULT_CHUNK_MINUTES,
  STUDIO_MEET_RECORDING_QUALITY_PRESETS,
  type StudioMeetRecordingQualityPreset,
} from "./recording-config"

export interface StudioMeetAvRecorderOptions {
  teamId: string
  supabaseId: string
  roomCode: string
  chunkDurationMinutes?: number
  qualityPreset?: StudioMeetRecordingQualityPreset
  stageContainer: HTMLElement
  getAudioTracks: () => MediaStreamTrack[]
  onStateChange?: (state: { isRecording: boolean; uploadedChunks: number }) => void
}

function pickSupportedVideoMimeType(): string {
  const candidates = [
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
    "video/mp4",
  ]
  for (const type of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) {
      return type
    }
  }
  return "video/webm"
}

function pickSupportedAudioMimeType(): string {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
  for (const type of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) {
      return type
    }
  }
  return "audio/webm"
}

/**
 * Grava vídeo + áudio da reunião inteira no navegador do organizador via Canvas + AudioContext,
 * fatiando em chunks sincronizados (vídeo+áudio para player e áudio leve para fila Whisper).
 */
export class StudioMeetAvRecorder {
  private readonly recordingSessionId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `rec-${Date.now()}`
  private readonly videoMimeType = pickSupportedVideoMimeType()
  private readonly audioMimeType = pickSupportedAudioMimeType()

  private audioContext: AudioContext | null = null
  private audioDest: MediaStreamAudioDestinationNode | null = null
  private connectedTrackIds = new Set<string>()
  private canvas: HTMLCanvasElement | null = null
  private drawTimer: number | null = null
  private sliceTimer: number | null = null
  private worker: Worker | null = null

  private videoRecorder: MediaRecorder | null = null
  private audioRecorder: MediaRecorder | null = null
  private videoBlobs: BlobPart[] = []
  private audioBlobs: BlobPart[] = []
  private currentPosition = 0
  private sliceStartedAt = Date.now()
  private uploadedChunks = 0
  private highestUploadedPosition = -1
  private isStopped = false
  private pendingUploads: Promise<void>[] = []

  constructor(private readonly options: StudioMeetAvRecorderOptions) {}

  start(): void {
    if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return

    const preset =
      STUDIO_MEET_RECORDING_QUALITY_PRESETS[this.options.qualityPreset ?? "720p"]
    const canvas = document.createElement("canvas")
    canvas.width = preset.width
    canvas.height = preset.height
    this.canvas = canvas

    const ctx = canvas.getContext("2d")
    const audioContext = new AudioContext()
    const audioDest = audioContext.createMediaStreamDestination()
    this.audioContext = audioContext
    this.audioDest = audioDest

    this.syncAudioTracks()

    const canvasStream = canvas.captureStream(preset.fps)
    const avStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioDest.stream.getAudioTracks(),
    ])

    const drawFrame = () => {
      if (!ctx || this.isStopped) return
      ctx.fillStyle = "#18191c"
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      const videos = Array.from(this.options.stageContainer.querySelectorAll("video")).filter(
        (v) => v.readyState >= 2 && v.videoWidth > 0,
      )
      if (videos.length === 0) {
        ctx.fillStyle = "#e4e4e7"
        ctx.font = "600 24px sans-serif"
        ctx.textAlign = "center"
        ctx.fillText("Studio Meet — Gravação ativa", canvas.width / 2, canvas.height / 2)
        return
      }

      const cols = videos.length === 1 ? 1 : videos.length <= 4 ? 2 : 3
      const rows = Math.ceil(videos.length / cols)
      const cellW = canvas.width / cols
      const cellH = canvas.height / rows

      videos.forEach((video, idx) => {
        const col = idx % cols
        const row = Math.floor(idx / cols)
        const scale = Math.min(cellW / video.videoWidth, cellH / video.videoHeight)
        const drawW = video.videoWidth * scale
        const drawH = video.videoHeight * scale
        const x = col * cellW + (cellW - drawW) / 2
        const y = row * cellH + (cellH - drawH) / 2
        ctx.drawImage(video, x, y, drawW, drawH)
      })
    }

    this.drawTimer = window.setInterval(() => {
      this.syncAudioTracks()
      drawFrame()
    }, Math.round(1000 / preset.fps))

    this.startNewSlice(avStream, audioDest.stream, preset)

    const chunkMs =
      Math.max(1, this.options.chunkDurationMinutes ?? STUDIO_MEET_DEFAULT_CHUNK_MINUTES) *
      60_000

    // Usa Web Worker quando disponível para evitar throttling agressivo em aba em segundo plano.
    if (typeof Worker !== "undefined") {
      try {
        const blob = new Blob(
          [`setInterval(() => postMessage("tick"), ${chunkMs});`],
          { type: "application/javascript" },
        )
        const workerUrl = URL.createObjectURL(blob)
        this.worker = new Worker(workerUrl)
        this.worker.onmessage = () => {
          if (!this.isStopped) {
            this.rotateSlice(avStream, audioDest.stream, preset)
          }
        }
        URL.revokeObjectURL(workerUrl)
      } catch {
        this.sliceTimer = window.setInterval(
          () => this.rotateSlice(avStream, audioDest.stream, preset),
          chunkMs,
        )
      }
    } else {
      this.sliceTimer = window.setInterval(
        () => this.rotateSlice(avStream, audioDest.stream, preset),
        chunkMs,
      )
    }

    this.options.onStateChange?.({ isRecording: true, uploadedChunks: this.uploadedChunks })
  }

  private syncAudioTracks(): void {
    if (!this.audioContext || !this.audioDest) return
    const tracks = this.options.getAudioTracks()
    for (const track of tracks) {
      if (track.readyState !== "live" || this.connectedTrackIds.has(track.id)) continue
      try {
        const source = this.audioContext.createMediaStreamSource(new MediaStream([track]))
        source.connect(this.audioDest)
        this.connectedTrackIds.add(track.id)
      } catch {
        // Ignora faixa indisponível.
      }
    }
  }

  private startNewSlice(
    avStream: MediaStream,
    audioStream: MediaStream,
    preset: (typeof STUDIO_MEET_RECORDING_QUALITY_PRESETS)["720p"],
  ): void {
    this.videoBlobs = []
    this.audioBlobs = []
    this.sliceStartedAt = Date.now()

    const videoRec = new MediaRecorder(avStream, {
      mimeType: this.videoMimeType,
      videoBitsPerSecond: preset.videoBitsPerSecond,
      audioBitsPerSecond: preset.audioBitsPerSecond,
    })
    const audioRec = new MediaRecorder(audioStream, {
      mimeType: this.audioMimeType,
      audioBitsPerSecond: preset.audioBitsPerSecond,
    })

    videoRec.ondataavailable = (e) => {
      if (e.data.size > 0) this.videoBlobs.push(e.data)
    }
    audioRec.ondataavailable = (e) => {
      if (e.data.size > 0) this.audioBlobs.push(e.data)
    }

    videoRec.start(1000)
    audioRec.start(1000)
    this.videoRecorder = videoRec
    this.audioRecorder = audioRec
  }

  private rotateSlice(
    avStream: MediaStream,
    audioStream: MediaStream,
    preset: (typeof STUDIO_MEET_RECORDING_QUALITY_PRESETS)["720p"],
  ): void {
    const position = this.currentPosition
    this.currentPosition += 1
    const uploadPromise = this.flushCurrentRecorders(position)
    this.pendingUploads.push(uploadPromise)
    this.startNewSlice(avStream, audioStream, preset)
  }

  private async flushCurrentRecorders(position: number): Promise<void> {
    const vRec = this.videoRecorder
    const aRec = this.audioRecorder
    const vParts = this.videoBlobs
    const aParts = this.audioBlobs
    const durationSeconds = Math.max(1, Math.round((Date.now() - this.sliceStartedAt) / 1000))

    const stopRec = (rec: MediaRecorder | null) =>
      new Promise<void>((resolve) => {
        if (!rec || rec.state === "inactive") {
          resolve()
          return
        }
        rec.onstop = () => resolve()
        rec.stop()
      })

    await Promise.all([stopRec(vRec), stopRec(aRec)])

    const videoBlob = new Blob(vParts, { type: this.videoMimeType })
    const audioBlob = new Blob(aParts, { type: this.audioMimeType })
    if (audioBlob.size === 0) return

    try {
      const headers = {
        "Content-Type": "application/json",
        "x-supabase-user-id": this.options.supabaseId,
        "x-team-id": this.options.teamId,
      }
      const urlRes = await fetch(
        `${API_CLIENT_BASE}/teams/${this.options.teamId}/studio-meet/rooms/${this.options.roomCode}/recordings/chunk-url`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            recordingSessionId: this.recordingSessionId,
            position,
            mimeType: this.audioMimeType,
          }),
        },
      )
      const urlJson = await urlRes.json().catch(() => null)
      if (!urlRes.ok || !urlJson?.isValid) return

      const { video, audio } = urlJson.result as {
        video: { signedUrl: string; storagePath: string }
        audio: { signedUrl: string; storagePath: string }
      }

      const [videoUploadRes, audioUploadRes] = await Promise.all([
        videoBlob.size > 0
          ? fetch(video.signedUrl, {
              method: "PUT",
              headers: { "Content-Type": this.videoMimeType },
              body: videoBlob,
            })
          : Promise.resolve(null),
        fetch(audio.signedUrl, {
          method: "PUT",
          headers: { "Content-Type": this.audioMimeType },
          body: audioBlob,
        }),
      ])

      if ((videoUploadRes && !videoUploadRes.ok) || !audioUploadRes.ok) {
        throw new Error(
          `Falha no upload para o Storage (video=${videoUploadRes?.status ?? "skip"}, audio=${audioUploadRes.status})`,
        )
      }

      const registerRes = await fetch(
        `${API_CLIENT_BASE}/teams/${this.options.teamId}/studio-meet/rooms/${this.options.roomCode}/recordings/chunks`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            recordingSessionId: this.recordingSessionId,
            position,
            videoStoragePath: videoBlob.size > 0 ? video.storagePath : null,
            videoSizeBytes: videoBlob.size > 0 ? videoBlob.size : null,
            audioStoragePath: audio.storagePath,
            audioSizeBytes: audioBlob.size,
            mimeType: this.audioMimeType,
            durationSeconds,
          }),
        },
      )

      const registerJson = await registerRes.json().catch(() => null)
      if (!registerRes.ok || registerJson?.isValid === false) {
        throw new Error(`Falha ao registrar chunk ${position} (${registerRes.status})`)
      }

      this.uploadedChunks += 1
      this.highestUploadedPosition = Math.max(this.highestUploadedPosition, position)
      this.options.onStateChange?.({
        isRecording: !this.isStopped,
        uploadedChunks: this.uploadedChunks,
      })
    } catch (error) {
      console.error("[StudioMeetAvRecorder] Falha ao enviar chunk:", error)
    }
  }

  async stopAndFinalize(): Promise<void> {
    if (this.isStopped) return
    this.isStopped = true

    if (this.drawTimer !== null) window.clearInterval(this.drawTimer)
    if (this.sliceTimer !== null) window.clearInterval(this.sliceTimer)
    this.worker?.terminate()
    this.worker = null

    const finalPosition = this.currentPosition
    this.currentPosition += 1
    this.pendingUploads.push(this.flushCurrentRecorders(finalPosition))

    await Promise.allSettled(this.pendingUploads)
    await this.audioContext?.close().catch(() => undefined)
    this.options.onStateChange?.({ isRecording: false, uploadedChunks: this.uploadedChunks })

    if (this.highestUploadedPosition < 0) return

    await fetch(
      `${API_CLIENT_BASE}/teams/${this.options.teamId}/studio-meet/rooms/${this.options.roomCode}/recordings/finalize`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-supabase-user-id": this.options.supabaseId,
          "x-team-id": this.options.teamId,
        },
        body: JSON.stringify({
          recordingSessionId: this.recordingSessionId,
          totalChunks: this.highestUploadedPosition + 1,
        }),
      },
    ).catch((error) => {
      console.error("[StudioMeetAvRecorder] Falha ao finalizar gravação:", error)
    })
  }
}
