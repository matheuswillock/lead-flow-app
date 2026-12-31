"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  isTrackReference,
  useChat,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  useTracks,
} from "@livekit/components-react"
import { ConnectionState, RoomEvent, Track, VideoPresets, type RoomOptions } from "livekit-client"
import {
  Clock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  ShieldAlert,
  Users,
  Video,
  VideoOff,
  X,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/reui/avatar"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Card } from "@/components/reui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/reui/tooltip"
import { toast } from "@/components/smoothui/toast"
import { API_CLIENT_BASE } from "@/lib/route-map"
import { getParticipantInitials, parseParticipantAvatarUrl } from "@/lib/studio-meet/avatar"
import { StudioMeetAvRecorder } from "@/lib/studio-meet/room-av-recorder"
import type { StudioMeetRecordingQualityPreset } from "@/lib/studio-meet/recording-config"
import {
  StudioMeetChatPanel,
  type MessageReactionsMap,
  type StudioMeetChatItem,
} from "./StudioMeetChatPanel"
import { StudioMeetDeviceSettingsPopover } from "./StudioMeetDeviceSettingsPopover"

export interface StudioMeetStageProps {
  token: string
  serverUrl: string
  roomCode: string
  roomTitle: string
  endsAt: string
  role: "organizer" | "co_organizer" | "guest"
  teamId?: string
  supabaseId?: string
  localAvatarUrl?: string | null
  recordingConfig?: {
    chunkDurationMinutes: number
    retentionDays: number
    qualityPreset: StudioMeetRecordingQualityPreset
  }
  onLeave: () => void
}

interface ExtensionContextDto {
  endsAt: string
  extendedMinutes: number
  remainingExtensionMinutes: number
  canExtend: boolean
  nextMeeting: { id: string; title: string; startsAt: string } | null
}

const REACTION_DATA_TOPIC = "studio-meet-reaction"

function buildLiveKitRoomOptions(): RoomOptions {
  return {
    adaptiveStream: true,
    dynacast: true,
    videoCaptureDefaults: {
      resolution: VideoPresets.h720.resolution,
    },
    publishDefaults: {
      videoCodec: "h264",
      degradationPreference: "maintain-resolution",
      screenShareEncoding: {
        maxBitrate: 3_000_000,
        maxFramerate: 30,
      },
    },
  }
}

function StageInner({
  roomCode,
  roomTitle,
  endsAt,
  role,
  teamId,
  supabaseId,
  localAvatarUrl,
  recordingConfig,
  onLeave,
}: Omit<StudioMeetStageProps, "token" | "serverUrl">) {
  const room = useRoomContext()
  const participants = useParticipants()
  const stageRef = useRef<HTMLDivElement | null>(null)
  const recorderRef = useRef<StudioMeetAvRecorder | null>(null)
  const [isRecordingActive, setIsRecordingActive] = useState(false)
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant()
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  )
  const { chatMessages, send: sendChatMessage, isSending } = useChat()

  const [activeSidePanel, setActiveSidePanel] = useState<"none" | "chat" | "participants">("none")
  const [chatDraft, setChatDraft] = useState("")
  const [localMessages, setLocalMessages] = useState<StudioMeetChatItem[]>([])
  const [reactionsByMessageId, setReactionsByMessageId] = useState<MessageReactionsMap>({})
  const [unreadCount, setUnreadCount] = useState(0)
  const seenMessageIdsRef = useRef<Set<string>>(new Set())

  const [isMobileViewport, setIsMobileViewport] = useState(false)
  const [currentEndsAt, setCurrentEndsAt] = useState(endsAt)
  const [extensionContext, setExtensionContext] = useState<ExtensionContextDto | null>(null)
  const [showExtensionPrompt, setShowExtensionPrompt] = useState(false)
  const [isExtending, setIsExtending] = useState(false)
  const [remainingMinutesText, setRemainingMinutesText] = useState("")
  const hasFetchedExtensionRef = useRef(false)

  const canModerate = role === "organizer" || role === "co_organizer"

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)")
    const sync = () => setIsMobileViewport(media.matches)
    sync()
    media.addEventListener("change", sync)
    return () => media.removeEventListener("change", sync)
  }, [])

  const applyReactionToggle = useCallback(
    (messageId: string, emoji: string, reactorName: string) => {
      setReactionsByMessageId((prev) => {
        const currentForMsg = prev[messageId] ?? {}
        const reactors = currentForMsg[emoji] ?? []
        const exists = reactors.includes(reactorName)
        const nextReactors = exists
          ? reactors.filter((name) => name !== reactorName)
          : [...reactors, reactorName]

        return {
          ...prev,
          [messageId]: {
            ...currentForMsg,
            [emoji]: nextReactors,
          },
        }
      })
    },
    [],
  )

  useEffect(() => {
    const handleDataReceived = (payload: Uint8Array, _p: unknown, _k: unknown, topic?: string) => {
      if (topic !== REACTION_DATA_TOPIC) return
      try {
        const decoded = JSON.parse(new TextDecoder().decode(payload)) as {
          messageId?: string
          emoji?: string
          reactorName?: string
        }
        if (decoded.messageId && decoded.emoji && decoded.reactorName) {
          applyReactionToggle(decoded.messageId, decoded.emoji, decoded.reactorName)
        }
      } catch {
        // Ignora pacotes malformados
      }
    }

    room.on(RoomEvent.DataReceived, handleDataReceived)
    return () => {
      room.off(RoomEvent.DataReceived, handleDataReceived)
    }
  }, [applyReactionToggle, room])

  useEffect(() => {
    const handleInjectedMessage = (event: Event) => {
      const detail = (event as CustomEvent<Partial<StudioMeetChatItem>>).detail
      if (!detail?.message) return
      const newItem: StudioMeetChatItem = {
        id: detail.id || `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderIdentity: detail.senderIdentity || "guest:remote",
        senderName: detail.senderName || "Participante",
        avatarUrl: detail.avatarUrl ?? null,
        message: detail.message,
        timestamp: detail.timestamp ?? Date.now(),
        isLocal: Boolean(detail.isLocal),
      }
      setLocalMessages((prev) => [...prev, newItem])
    }

    window.addEventListener("studio-meet:chat-message", handleInjectedMessage)
    return () => window.removeEventListener("studio-meet:chat-message", handleInjectedMessage)
  }, [])

  const mergedMessages = useMemo<StudioMeetChatItem[]>(() => {
    const fromLiveKit: StudioMeetChatItem[] = chatMessages.map((msg) => {
      const isLocal = msg.from?.identity === localParticipant.identity
      const parsedMeta = parseParticipantAvatarUrl(msg.from?.metadata)
      return {
        id: msg.id,
        senderIdentity: msg.from?.identity ?? "unknown",
        senderName: msg.from?.name || msg.from?.identity || "Participante",
        avatarUrl: isLocal ? (parsedMeta ?? localAvatarUrl ?? null) : parsedMeta,
        message: msg.message,
        timestamp: msg.timestamp,
        isLocal,
      }
    })

    const map = new Map<string, StudioMeetChatItem>()
    for (const item of [...fromLiveKit, ...localMessages]) {
      map.set(item.id, item)
    }
    return Array.from(map.values()).sort((a, b) => a.timestamp - b.timestamp)
  }, [chatMessages, localAvatarUrl, localParticipant.identity, localMessages])

  useEffect(() => {
    if (activeSidePanel === "chat") {
      for (const msg of mergedMessages) {
        seenMessageIdsRef.current.add(msg.id)
      }
      setUnreadCount(0)
      return
    }

    let newUnread = 0
    for (const msg of mergedMessages) {
      if (!seenMessageIdsRef.current.has(msg.id)) {
        seenMessageIdsRef.current.add(msg.id)
        if (!msg.isLocal) {
          newUnread += 1
        }
      }
    }
    if (newUnread > 0) {
      setUnreadCount((prev) => prev + newUnread)
    }
  }, [activeSidePanel, mergedMessages])

  const fetchExtensionContext = useCallback(async () => {
    if (!canModerate || !teamId || !supabaseId) return
    try {
      const res = await fetch(
        `${API_CLIENT_BASE}/teams/${teamId}/studio-meet/rooms/${roomCode}/extend`,
        {
          headers: {
            "x-supabase-user-id": supabaseId,
            "x-team-id": teamId,
          },
        },
      )
      const data = await res.json().catch(() => null)
      if (res.ok && data?.isValid && data?.result) {
        setExtensionContext(data.result as ExtensionContextDto)
        setCurrentEndsAt(data.result.endsAt)
      }
    } catch {
      // Silencioso para não interromper a chamada
    }
  }, [canModerate, roomCode, supabaseId, teamId])

  useEffect(() => {
    const updateCountdown = () => {
      const diffMs = new Date(currentEndsAt).getTime() - Date.now()
      const diffMinutes = Math.max(0, Math.ceil(diffMs / 60_000))
      setRemainingMinutesText(`${diffMinutes} min`)

      if (canModerate && diffMs > 0 && diffMs <= 5 * 60_000 && !hasFetchedExtensionRef.current) {
        hasFetchedExtensionRef.current = true
        setShowExtensionPrompt(true)
        void fetchExtensionContext()
      }
    }
    updateCountdown()
    const interval = setInterval(updateCountdown, 15_000)
    return () => clearInterval(interval)
  }, [canModerate, currentEndsAt, fetchExtensionContext])

  useEffect(() => {
    if (!canModerate || !teamId || !supabaseId) return
    const interval = setInterval(async () => {
      try {
        const pcStats = await room.engine?.pcManager?.publisher?.getStats()
        if (!pcStats) return

        let rttMs: number | null = null
        const bitrateKbps: number | null = null
        let fps: number | null = null
        let resolutionHeight: number | null = null
        let packetLossPercent: number | null = null
        let qualityLimitationReason: string | null = null

        pcStats.forEach((stat) => {
          if (stat.type === "candidate-pair" && stat.state === "succeeded") {
            if (typeof stat.currentRoundTripTime === "number") {
              rttMs = Math.round(stat.currentRoundTripTime * 1000)
            }
          }
          if (stat.type === "outbound-rtp" && stat.kind === "video") {
            if (typeof stat.framesPerSecond === "number") fps = Math.round(stat.framesPerSecond)
            if (typeof stat.frameHeight === "number") resolutionHeight = stat.frameHeight
            if (typeof stat.qualityLimitationReason === "string") {
              qualityLimitationReason = stat.qualityLimitationReason
            }
          }
          if (stat.type === "remote-inbound-rtp" && stat.kind === "video") {
            if (typeof stat.fractionLost === "number") {
              packetLossPercent = Number((stat.fractionLost * 100).toFixed(2))
            }
          }
        })

        await fetch(`${API_CLIENT_BASE}/teams/${teamId}/studio-meet/rooms/${roomCode}/telemetry`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-supabase-user-id": supabaseId,
            "x-team-id": teamId,
          },
          body: JSON.stringify({
            samples: [
              {
                resolutionHeight,
                fps,
                bitrateKbps,
                packetLossPercent,
                rttMs,
                qualityLimitationReason,
              },
            ],
          }),
        })
      } catch {
        // Telemetria best-effort
      }
    }, 20_000)

    return () => clearInterval(interval)
  }, [canModerate, room, roomCode, supabaseId, teamId])

  const handleExtendMeeting = async () => {
    if (!teamId || !supabaseId) return
    setIsExtending(true)
    try {
      const res = await fetch(
        `${API_CLIENT_BASE}/teams/${teamId}/studio-meet/rooms/${roomCode}/extend`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-supabase-user-id": supabaseId,
            "x-team-id": teamId,
          },
          body: JSON.stringify({ incrementMinutes: 15 }),
        },
      )
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.isValid) {
        throw new Error(data?.errorMessages?.join(", ") || "Não foi possível prorrogar.")
      }
      setCurrentEndsAt(data.result.room.endsAt)
      setShowExtensionPrompt(false)
      hasFetchedExtensionRef.current = false
      toast.success("Reunião prorrogada em +15 minutos.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao prorrogar reunião.")
    } finally {
      setIsExtending(false)
    }
  }

  const handleModerate = async (
    targetIdentity: string,
    action: "mute_audio" | "mute_video" | "kick",
    trackSid?: string,
  ) => {
    if (!teamId || !supabaseId) return
    try {
      const res = await fetch(
        `${API_CLIENT_BASE}/teams/${teamId}/studio-meet/rooms/${roomCode}/moderate`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-supabase-user-id": supabaseId,
            "x-team-id": teamId,
          },
          body: JSON.stringify({ targetIdentity, action, trackSid }),
        },
      )
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.isValid) {
        throw new Error(data?.errorMessages?.join(", ") || "Falha ao moderar participante.")
      }
      toast.success("Ação de moderação aplicada.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro na moderação.")
    }
  }

  const handleSendChat = async () => {
    const msg = chatDraft.trim()
    if (!msg) return
    if (room.state === ConnectionState.Connected) {
      await sendChatMessage(msg)
    } else {
      const localItem: StudioMeetChatItem = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderIdentity: localParticipant.identity || "local",
        senderName: localParticipant.name || "Você",
        avatarUrl: localAvatarUrl ?? null,
        message: msg,
        timestamp: Date.now(),
        isLocal: true,
      }
      seenMessageIdsRef.current.add(localItem.id)
      setLocalMessages((prev) => [...prev, localItem])
    }
    setChatDraft("")
  }

  const handleToggleReaction = (messageId: string, emoji: string) => {
    const reactorName = localParticipant.name || "Você"
    applyReactionToggle(messageId, emoji, reactorName)

    if (room.state === ConnectionState.Connected) {
      const payload = new TextEncoder().encode(
        JSON.stringify({ messageId, emoji, reactorName }),
      )
      void localParticipant.publishData(payload, {
        reliable: true,
        topic: REACTION_DATA_TOPIC,
      })
    }
  }

  const screenShareTrack = useMemo(
    () =>
      tracks.find(
        (t) =>
          isTrackReference(t) &&
          t.source === Track.Source.ScreenShare &&
          t.publication.isSubscribed !== false,
      ),
    [tracks],
  )
  const cameraTracks = useMemo(
    () => tracks.filter((t) => t.source === Track.Source.Camera),
    [tracks],
  )

  useEffect(() => {
    if (role !== "organizer" || !teamId || !supabaseId || !stageRef.current) return

    const recorder = new StudioMeetAvRecorder({
      teamId,
      supabaseId,
      roomCode,
      chunkDurationMinutes: recordingConfig?.chunkDurationMinutes,
      qualityPreset: recordingConfig?.qualityPreset,
      stageContainer: stageRef.current,
      getAudioTracks: () => {
        const audioTracks: MediaStreamTrack[] = []
        const localMic = localParticipant.getTrackPublication(Track.Source.Microphone)?.track
        if (localMic?.mediaStreamTrack) audioTracks.push(localMic.mediaStreamTrack)
        for (const p of room.remoteParticipants.values()) {
          const remoteMic = p.getTrackPublication(Track.Source.Microphone)?.track
          if (remoteMic?.mediaStreamTrack) audioTracks.push(remoteMic.mediaStreamTrack)
        }
        return audioTracks
      },
      onStateChange: (state) => setIsRecordingActive(state.isRecording),
    })

    recorder.start()
    recorderRef.current = recorder

    const handlePageHide = () => {
      void recorder.stopAndFinalize()
    }
    window.addEventListener("pagehide", handlePageHide)

    return () => {
      window.removeEventListener("pagehide", handlePageHide)
      void recorder.stopAndFinalize()
      recorderRef.current = null
    }
  }, [
    localParticipant,
    recordingConfig?.chunkDurationMinutes,
    recordingConfig?.qualityPreset,
    role,
    room,
    roomCode,
    supabaseId,
    teamId,
  ])

  const handleLeaveRoom = useCallback(async () => {
    if (recorderRef.current) {
      await recorderRef.current.stopAndFinalize()
      recorderRef.current = null
    }
    onLeave()
  }, [onLeave])

  return (
    <TooltipProvider>
      <div
        ref={stageRef}
        className="flex h-full min-h-[82vh] flex-col overflow-hidden rounded-2xl bg-[#131314] text-zinc-50"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs text-zinc-300">
          <div className="flex min-w-0 items-center gap-2">
            <Video className="size-4 shrink-0 text-primary" />
            <span className="truncate text-sm font-medium text-zinc-100">{roomTitle}</span>
            <span className="text-zinc-600">|</span>
            <span className="font-mono text-zinc-400">{roomCode}</span>
            {isRecordingActive && (
              <Badge
                data-testid="studio-meet-recording-badge"
                variant="destructive"
                className="ml-1 gap-1.5 text-[11px]"
              >
                <span className="size-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none" />
                Gravando
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-zinc-300">
              <Clock className="size-3.5 text-primary" />
              Restam {remainingMinutesText}
            </span>
            <Badge variant="outline" className="border-zinc-700 bg-zinc-900 text-zinc-200">
              {participants.length} na sala
            </Badge>
          </div>
        </header>

        {showExtensionPrompt && canModerate && (
          <div className="mx-3 mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <div className="space-y-0.5">
              <p className="font-medium">
                Faltam menos de 5 minutos para o encerramento automático desta sala.
              </p>
              {extensionContext?.nextMeeting && (
                <p className="text-amber-300/90">
                  Próxima reunião agendada: {extensionContext.nextMeeting.title} (
                  {new Date(extensionContext.nextMeeting.startsAt).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  )
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {extensionContext?.canExtend !== false && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void handleExtendMeeting()}
                  disabled={isExtending}
                >
                  {isExtending ? "Prorrogando..." : "Prorrogar +15 min"}
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowExtensionPrompt(false)}
                className="text-zinc-300"
              >
                Dispensar
              </Button>
            </div>
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 gap-3 px-3 pb-2">
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {screenShareTrack && isTrackReference(screenShareTrack) && (
              <div className="relative aspect-video max-h-[52vh] w-full overflow-hidden rounded-2xl border border-zinc-800 bg-black">
                <VideoTrack trackRef={screenShareTrack} className="h-full w-full object-contain" />
                <span className="absolute bottom-3 left-3 rounded bg-black/70 px-2 py-0.5 text-xs text-white">
                  Tela de {screenShareTrack.participant.name || screenShareTrack.participant.identity}
                </span>
              </div>
            )}

            <div
              className={
                screenShareTrack
                  ? "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
                  : cameraTracks.length <= 1
                    ? "grid flex-1 auto-rows-fr grid-cols-1 gap-3"
                    : cameraTracks.length <= 4
                      ? "grid flex-1 auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2"
                      : "grid flex-1 auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
              }
            >
              {cameraTracks.map((trackRef) => {
                const name = trackRef.participant.name || trackRef.participant.identity
                const avatarUrl =
                  parseParticipantAvatarUrl(trackRef.participant.metadata) ??
                  (trackRef.participant.isLocal ? (localAvatarUrl ?? null) : null)
                const hasVideo =
                  isTrackReference(trackRef) &&
                  trackRef.publication.isSubscribed !== false &&
                  !trackRef.publication.isMuted &&
                  !!trackRef.publication.track

                return (
                  <div
                    key={`${trackRef.participant.identity}-${trackRef.source}`}
                    className="relative flex min-h-[200px] items-center justify-center overflow-hidden rounded-2xl border border-zinc-800/80 bg-[#202124]"
                  >
                    {hasVideo && isTrackReference(trackRef) ? (
                      <VideoTrack trackRef={trackRef} className="h-full w-full object-cover" />
                    ) : (
                      <Avatar className="size-24 border-2 border-zinc-700">
                        {avatarUrl && <AvatarImage src={avatarUrl} alt={name} />}
                        <AvatarFallback className="bg-zinc-700/80 text-2xl font-semibold text-zinc-100">
                          {getParticipantInitials(name)}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
                      <span className="truncate rounded bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
                        {name}
                        {trackRef.participant.isLocal ? " (Você)" : ""}
                      </span>
                      {!trackRef.participant.isMicrophoneEnabled && (
                        <span
                          className="rounded-full bg-red-600/90 p-1.5 text-white"
                          aria-label="Microfone mudo"
                        >
                          <MicOff className="size-3.5" />
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {activeSidePanel === "chat" && (
            <StudioMeetChatPanel
              messages={mergedMessages}
              reactionsByMessageId={reactionsByMessageId}
              chatDraft={chatDraft}
              isSending={isSending}
              onChatDraftChange={setChatDraft}
              onSendMessage={handleSendChat}
              onToggleReaction={handleToggleReaction}
              onMinimize={() => setActiveSidePanel("none")}
            />
          )}

          {activeSidePanel === "participants" && (
            <aside className="absolute inset-0 z-20 flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#202124] sm:static sm:w-80">
              <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
                <span className="text-sm font-medium text-zinc-100">Pessoas na chamada</span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Minimizar painel"
                      onClick={() => setActiveSidePanel("none")}
                      className="size-9 rounded-full text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
                    >
                      <X className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Minimizar painel</TooltipContent>
                </Tooltip>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
                {participants.map((participant) => {
                  const audioPub = participant.getTrackPublication(Track.Source.Microphone)
                  const videoPub = participant.getTrackPublication(Track.Source.Camera)
                  const pName = participant.name || participant.identity
                  const pAvatar =
                    parseParticipantAvatarUrl(participant.metadata) ??
                    (participant.isLocal ? (localAvatarUrl ?? null) : null)

                  return (
                    <Card
                      key={participant.identity}
                      className="border-zinc-800 bg-zinc-900/90 p-3 text-zinc-100"
                    >
                      <div className="flex items-center gap-2.5">
                        <Avatar className="size-8 shrink-0 border border-zinc-700">
                          {pAvatar && <AvatarImage src={pAvatar} alt={pName} />}
                          <AvatarFallback className="bg-zinc-700 text-xs font-semibold text-zinc-100">
                            {getParticipantInitials(pName)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate font-medium">
                          {pName}
                          {participant.isLocal ? " (Você)" : ""}
                        </span>
                      </div>
                      {canModerate && !participant.isLocal && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {audioPub?.trackSid && !audioPub.isMuted && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              className="h-7 border border-zinc-700 bg-zinc-800 px-2 text-[11px] text-zinc-100"
                              onClick={() =>
                                void handleModerate(
                                  participant.identity,
                                  "mute_audio",
                                  audioPub.trackSid,
                                )
                              }
                            >
                              Silenciar
                            </Button>
                          )}
                          {videoPub?.trackSid && !videoPub.isMuted && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              className="h-7 border border-zinc-700 bg-zinc-800 px-2 text-[11px] text-zinc-100"
                              onClick={() =>
                                void handleModerate(
                                  participant.identity,
                                  "mute_video",
                                  videoPub.trackSid,
                                )
                              }
                            >
                              Desligar câmera
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => void handleModerate(participant.identity, "kick")}
                          >
                            <ShieldAlert className="size-3" />
                            Remover
                          </Button>
                        </div>
                      )}
                    </Card>
                  )
                })}
              </div>
            </aside>
          )}
        </div>

        <footer className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="hidden min-w-0 items-center gap-2 text-xs text-zinc-400 sm:flex">
            <span className="truncate">{roomCode}</span>
          </div>

          <div className="flex items-center justify-center gap-2 rounded-full bg-[#202124] px-3 py-1.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant={isMicrophoneEnabled ? "secondary" : "destructive"}
                  aria-label={isMicrophoneEnabled ? "Silenciar microfone" : "Ativar microfone"}
                  onClick={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}
                  className={
                    isMicrophoneEnabled
                      ? "size-11 rounded-full bg-zinc-700/80 text-zinc-100 hover:bg-zinc-600"
                      : "size-11 rounded-full"
                  }
                >
                  {isMicrophoneEnabled ? <Mic className="size-5" /> : <MicOff className="size-5" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {isMicrophoneEnabled ? "Silenciar microfone" : "Ativar microfone"}
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant={isCameraEnabled ? "secondary" : "destructive"}
                  aria-label={isCameraEnabled ? "Desligar câmera" : "Ativar câmera"}
                  onClick={() => void localParticipant.setCameraEnabled(!isCameraEnabled)}
                  className={
                    isCameraEnabled
                      ? "size-11 rounded-full bg-zinc-700/80 text-zinc-100 hover:bg-zinc-600"
                      : "size-11 rounded-full"
                  }
                >
                  {isCameraEnabled ? <Video className="size-5" /> : <VideoOff className="size-5" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {isCameraEnabled ? "Desligar câmera" : "Ativar câmera"}
              </TooltipContent>
            </Tooltip>

            {!isMobileViewport && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    size="icon"
                    variant={isScreenShareEnabled ? "default" : "secondary"}
                    aria-label={
                      isScreenShareEnabled ? "Parar compartilhamento" : "Compartilhar tela"
                    }
                    onClick={() =>
                      void localParticipant.setScreenShareEnabled(!isScreenShareEnabled, {
                        audio: true,
                        resolution: VideoPresets.h1080.resolution,
                      })
                    }
                    className={
                      !isScreenShareEnabled
                        ? "size-11 rounded-full bg-zinc-700/80 text-zinc-100 hover:bg-zinc-600"
                        : "size-11 rounded-full"
                    }
                  >
                    <MonitorUp className="size-5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {isScreenShareEnabled ? "Parar compartilhamento" : "Compartilhar tela"}
                </TooltipContent>
              </Tooltip>
            )}

            <StudioMeetDeviceSettingsPopover />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="destructive"
                  aria-label="Sair da reunião"
                  onClick={() => void handleLeaveRoom()}
                  className="h-11 w-14 rounded-full"
                >
                  <PhoneOff className="size-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Sair da reunião</TooltipContent>
            </Tooltip>
          </div>

          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant={activeSidePanel === "chat" ? "default" : "secondary"}
                  aria-label={activeSidePanel === "chat" ? "Minimizar chat" : "Abrir chat"}
                  onClick={() => setActiveSidePanel((p) => (p === "chat" ? "none" : "chat"))}
                  className={`relative size-11 rounded-full ${
                    activeSidePanel !== "chat"
                      ? "bg-[#202124] text-zinc-100 hover:bg-zinc-700"
                      : ""
                  } ${
                    unreadCount > 0 && activeSidePanel !== "chat"
                      ? "animate-pulse ring-2 ring-primary motion-reduce:animate-none"
                      : ""
                  }`}
                >
                  <MessageSquare className="size-5" />
                  {unreadCount > 0 && activeSidePanel !== "chat" && (
                    <Badge
                      data-testid="studio-meet-unread-badge"
                      className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground"
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </Badge>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {activeSidePanel === "chat"
                  ? "Minimizar chat"
                  : unreadCount > 0
                    ? `Abrir chat (${unreadCount} não lida${unreadCount > 1 ? "s" : ""})`
                    : "Abrir chat"}
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant={activeSidePanel === "participants" ? "default" : "secondary"}
                  aria-label={
                    activeSidePanel === "participants"
                      ? "Minimizar participantes"
                      : "Participantes"
                  }
                  onClick={() =>
                    setActiveSidePanel((p) => (p === "participants" ? "none" : "participants"))
                  }
                  className={
                    activeSidePanel !== "participants"
                      ? "size-11 rounded-full bg-[#202124] text-zinc-100 hover:bg-zinc-700"
                      : "size-11 rounded-full"
                  }
                >
                  <Users className="size-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Participantes ({participants.length})</TooltipContent>
            </Tooltip>
          </div>
        </footer>
      </div>
    </TooltipProvider>
  )
}

export function StudioMeetRoomStage(props: StudioMeetStageProps) {
  const roomOptions = useMemo(() => buildLiveKitRoomOptions(), [])

  return (
    <LiveKitRoom
      token={props.token}
      serverUrl={props.serverUrl}
      connect
      audio
      video
      options={roomOptions}
      className="w-full"
    >
      <RoomAudioRenderer />
      <StageInner
        roomCode={props.roomCode}
        roomTitle={props.roomTitle}
        endsAt={props.endsAt}
        role={props.role}
        teamId={props.teamId}
        supabaseId={props.supabaseId}
        localAvatarUrl={props.localAvatarUrl}
        recordingConfig={props.recordingConfig}
        onLeave={props.onLeave}
      />
    </LiveKitRoom>
  )
}
