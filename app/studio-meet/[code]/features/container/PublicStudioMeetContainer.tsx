"use client"

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { Mic, MicOff, Video, VideoOff, Volume2 } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"
import { StudioMeetRoomStage } from "@/components/studio-meet/StudioMeetRoomStage"
import {
  fetchPublicStudioMeetRoom,
  joinPublicStudioMeetRoom,
  type PublicStudioMeetRoomDto,
  type PublicStudioMeetTokenDto,
} from "../services/PublicStudioMeetService"

export function PublicStudioMeetContainer({ code }: { code: string }) {
  const [info, setInfo] = useState<PublicStudioMeetRoomDto | null>(null)
  const [guestName, setGuestName] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [isJoining, setIsJoining] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [session, setSession] = useState<PublicStudioMeetTokenDto | null>(null)

  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null)
  const [micEnabled, setMicEnabled] = useState(true)
  const [camEnabled, setCamEnabled] = useState(true)
  const [mediaPermissionDenied, setMediaPermissionDenied] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    let active = true
    setIsLoading(true)
    fetchPublicStudioMeetRoom(code)
      .then((res) => {
        if (active) {
          setInfo(res)
          setErrorMessage(null)
        }
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(error instanceof Error ? error.message : "Sala não encontrada.")
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [code])

  const stopPreviewStream = useCallback((stream: MediaStream | null) => {
    if (!stream) return
    for (const track of stream.getTracks()) {
      track.stop()
    }
  }, [])

  useEffect(() => {
    return () => {
      stopPreviewStream(previewStream)
    }
  }, [previewStream, stopPreviewStream])

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = camEnabled ? previewStream : null
    }
  }, [camEnabled, previewStream])

  const requestMediaPreview = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      stopPreviewStream(previewStream)
      setPreviewStream(stream)
      setMediaPermissionDenied(false)
      setMicEnabled(true)
      setCamEnabled(true)
    } catch {
      setMediaPermissionDenied(true)
    }
  }

  const togglePreviewMic = () => {
    const next = !micEnabled
    setMicEnabled(next)
    previewStream?.getAudioTracks().forEach((t) => {
      t.enabled = next
    })
  }

  const togglePreviewCam = () => {
    const next = !camEnabled
    setCamEnabled(next)
    previewStream?.getVideoTracks().forEach((t) => {
      t.enabled = next
    })
  }

  const handleJoin = async (event: FormEvent) => {
    event.preventDefault()
    setIsJoining(true)
    setErrorMessage(null)
    try {
      const isDesktop = !window.matchMedia("(max-width: 767px)").matches
      const tokenPayload = await joinPublicStudioMeetRoom(code, guestName, isDesktop)
      stopPreviewStream(previewStream)
      setPreviewStream(null)
      setSession(tokenPayload)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Erro ao entrar na sala.")
    } finally {
      setIsJoining(false)
    }
  }

  if (session) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col bg-[#131314] p-3 sm:p-6">
        <StudioMeetRoomStage
          token={session.token}
          serverUrl={session.serverUrl}
          roomCode={session.room.code}
          roomTitle={session.room.title}
          endsAt={session.room.endsAt}
          role="guest"
          onLeave={() => setSession(null)}
        />
      </main>
    )
  }

  return (
    <main className="flex min-h-screen flex-col bg-[#131314] text-zinc-100">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <div className="flex items-center gap-2.5">
          <Video className="size-6 text-primary" />
          <span className="font-display text-lg font-semibold tracking-tight">
            Corretor Studio Meet
          </span>
        </div>
        <Badge variant="secondary" className="shrink-0 whitespace-nowrap bg-zinc-800 text-zinc-200">
          {code}
        </Badge>
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-6 sm:px-8">
        <div className="grid w-full items-center gap-8 lg:grid-cols-[1.45fr_1fr]">
          <div className="min-w-0 space-y-3">
            <div className="relative flex aspect-video min-h-[260px] w-full items-center justify-center overflow-hidden rounded-2xl border border-zinc-800 bg-[#202124] pb-16 sm:min-h-0 sm:pb-0">
              <span className="absolute left-4 top-3 z-10 rounded bg-black/50 px-2 py-0.5 text-xs font-medium text-zinc-100">
                {guestName.trim() || "Convidado"}
              </span>

              {previewStream && camEnabled ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full -scale-x-100 object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-3 px-6 text-center">
                  <p className="text-base font-medium text-zinc-100">
                    {previewStream
                      ? "Câmera desligada"
                      : "Ativar câmera e microfone para a reunião?"}
                  </p>
                  {!previewStream && (
                    <Button
                      type="button"
                      onClick={() => void requestMediaPreview()}
                      className="min-h-11 max-w-full whitespace-normal rounded-md px-4 text-center"
                    >
                      Permitir acesso ao microfone e à câmera
                    </Button>
                  )}
                  {mediaPermissionDenied && (
                    <p className="text-xs text-amber-300">
                      Permissão negada no navegador. Você ainda pode entrar com áudio/vídeo desativados.
                    </p>
                  )}
                </div>
              )}

              <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-3">
                <Button
                  type="button"
                  size="icon"
                  variant={micEnabled ? "secondary" : "destructive"}
                  aria-label={micEnabled ? "Desativar microfone" : "Ativar microfone"}
                  onClick={togglePreviewMic}
                  className="size-12 rounded-full"
                >
                  {micEnabled ? <Mic className="size-5" /> : <MicOff className="size-5" />}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant={camEnabled ? "secondary" : "destructive"}
                  aria-label={camEnabled ? "Desativar câmera" : "Ativar câmera"}
                  onClick={togglePreviewCam}
                  className="size-12 rounded-full"
                >
                  {camEnabled ? <Video className="size-5" /> : <VideoOff className="size-5" />}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/70 px-3 py-1.5">
                <Mic className="size-3.5" />
                {previewStream ? "Microfone pronto" : "Permissão pendente"}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/70 px-3 py-1.5">
                <Volume2 className="size-3.5" />
                Alto-falante padrão
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/70 px-3 py-1.5">
                <Video className="size-3.5" />
                {previewStream ? "Câmera pronta" : "Permissão pendente"}
              </span>
            </div>
          </div>

          <div className="flex min-w-0 flex-col items-center space-y-5 text-center">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-normal tracking-tight text-zinc-50">
                Pronto para participar?
              </h1>
              <p className="text-sm text-zinc-400">
                {info
                  ? `${info.room.title} • Organizador: ${info.room.organizerName}`
                  : "Sala de videochamada"}
              </p>
            </div>

            {isLoading ? (
              <p className="text-sm text-zinc-400">Carregando informações da sala...</p>
            ) : errorMessage && !info ? (
              <p className="text-sm text-red-400">{errorMessage}</p>
            ) : info && !info.joinWindow.allowed ? (
              <div className="w-full max-w-sm space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 text-sm text-zinc-300">
                <p>
                  {info.joinWindow.reason === "too_early"
                    ? "Esta sala abre automaticamente 15 minutos antes do horário agendado."
                    : "Esta reunião já foi encerrada."}
                </p>
                <p className="text-xs text-zinc-400">
                  Horário previsto:{" "}
                  {new Date(info.room.startsAt).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </p>
              </div>
            ) : (
              <form onSubmit={handleJoin} className="w-full max-w-sm space-y-4 text-left">
                {errorMessage && <p className="text-center text-sm text-red-400">{errorMessage}</p>}
                <div className="grid gap-2">
                  <Label htmlFor="guestName" className="text-zinc-200">
                    Seu nome
                  </Label>
                  <Input
                    id="guestName"
                    placeholder="Como você gostaria de aparecer?"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    required
                    minLength={2}
                    className="min-h-11 border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
                <Button
                  type="submit"
                  className="min-h-12 w-full rounded-full text-sm font-medium"
                  disabled={isJoining || guestName.trim().length < 2}
                >
                  {isJoining ? "Entrando..." : "Pedir para participar"}
                </Button>
              </form>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
