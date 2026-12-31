"use client"

import { useMemo, useState, type FormEvent } from "react"
import { Copy, Film, Play, Plus, Power, RefreshCw, Video } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/reui/tabs"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/reui/tooltip"
import { toast } from "@/components/smoothui/toast"
import { useUserContext } from "@/app/context/UserContext"
import { StudioMeetRecordingDialog } from "@/components/studio-meet/StudioMeetRecordingDialog"
import { StudioMeetRoomStage } from "@/components/studio-meet/StudioMeetRoomStage"
import { buildStudioMeetPath } from "@/lib/studio-meet/room-rules"
import { useStudioMeetWorkspace } from "../context/StudioMeetWorkspaceContext"

const STATUS_LABEL: Record<string, string> = {
  scheduled: "Agendada",
  live: "Ao vivo",
  ended: "Encerrada",
  cancelled: "Cancelada",
}

export function StudioMeetWorkspaceContainer() {
  const { user } = useUserContext()
  const {
    teamId,
    supabaseId,
    rooms,
    activeSession,
    isLoading,
    isCreating,
    errorMessage,
    reload,
    createRoom,
    joinRoom,
    endRoom,
    leaveSession,
  } = useStudioMeetWorkspace()

  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [title, setTitle] = useState("")
  const [durationMinutes, setDurationMinutes] = useState("30")
  const [filterTab, setFilterTab] = useState<"all" | "active" | "ended">("all")
  const [search, setSearch] = useState("")
  const [recordingDialogRoom, setRecordingDialogRoom] = useState<{
    code: string
    title: string
  } | null>(null)

  const formatRetentionLabel = (room: (typeof rooms)[number]) => {
    if (room.recordingStatus === "expired") return "Expirado (transcrição salva)"
    if (room.recordingExpiresAt) {
      const expiresDate = new Date(room.recordingExpiresAt)
      const diffDays = Math.max(0, Math.ceil((expiresDate.getTime() - Date.now()) / 86_400_000))
      return `Salvo por ${diffDays}d (até ${expiresDate.toLocaleDateString("pt-BR")})`
    }
    if (room.recordingStatus === "uploaded") return "Disponível"
    if (room.transcriptionStatus === "pending" || room.transcriptionStatus === "processing") {
      return "Transcrevendo..."
    }
    return "—"
  }

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rooms.filter((room) => {
      const isClosed = room.status === "ended" || room.status === "cancelled"
      if (filterTab === "active" && isClosed) return false
      if (filterTab === "ended" && !isClosed) return false
      if (!q) return true
      return (
        room.title.toLowerCase().includes(q) ||
        room.code.toLowerCase().includes(q) ||
        (room.lead?.name ?? "").toLowerCase().includes(q)
      )
    })
  }, [filterTab, rooms, search])

  const handleCreateInstantRoom = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) return
    const ok = await createRoom({
      title: title.trim(),
      startsAt: new Date().toISOString(),
      durationMinutes: Number(durationMinutes) || 30,
    })
    if (ok) {
      setTitle("")
      setDurationMinutes("30")
      setIsCreateOpen(false)
    }
  }

  const handleCopyGuestLink = async (code: string) => {
    const url = `${window.location.origin}${buildStudioMeetPath(code)}`
    await navigator.clipboard.writeText(url)
    toast.success("Link de convidado copiado.")
  }

  if (activeSession) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
        <StudioMeetRoomStage
          token={activeSession.token}
          serverUrl={activeSession.serverUrl}
          roomCode={activeSession.room.code}
          roomTitle={activeSession.room.title}
          endsAt={activeSession.room.endsAt}
          role={activeSession.role}
          teamId={teamId ?? undefined}
          supabaseId={supabaseId}
          localAvatarUrl={user?.profileIconUrl ?? null}
          recordingConfig={activeSession.recordingConfig}
          onLeave={leaveSession}
        />
      </div>
    )
  }

  return (
    <TooltipProvider>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Video className="size-5 text-primary" />
              <h1 className="font-display text-2xl font-bold tracking-tight">Studio Meet</h1>
              <Badge variant="secondary">Beta</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Salas de videochamada com link para convidados, compartilhamento de tela e moderação.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void reload()}
              disabled={isLoading}
              className="min-h-11 sm:min-h-9"
            >
              <RefreshCw className={isLoading ? "size-4 animate-spin motion-reduce:animate-none" : "size-4"} />
              Atualizar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsCreateOpen(true)}
              className="min-h-11 sm:min-h-9"
            >
              <Plus className="size-4" />
              Nova sala
            </Button>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs value={filterTab} onValueChange={(v) => setFilterTab(v as "all" | "active" | "ended")}>
            <TabsList className="h-auto">
              <TabsTrigger value="all" className="min-h-11 sm:min-h-8">
                Todas ({rooms.length})
              </TabsTrigger>
              <TabsTrigger value="active" className="min-h-11 sm:min-h-8">
                Ativas
              </TabsTrigger>
              <TabsTrigger value="ended" className="min-h-11 sm:min-h-8">
                Encerradas
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título, código ou lead..."
            className="w-full sm:w-72"
          />
        </div>

        {errorMessage && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {errorMessage}
          </p>
        )}

        {!isLoading && filteredRooms.length === 0 ? (
          <div className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
            {rooms.length === 0
              ? "Nenhuma sala Studio Meet criada para este time ainda."
              : "Nenhuma sala encontrada para o filtro atual."}
          </div>
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-lg border md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reunião</TableHead>
                    <TableHead>Link da reunião</TableHead>
                    <TableHead>Horário</TableHead>
                    <TableHead>Duração</TableHead>
                    <TableHead>Retenção do vídeo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRooms.map((room) => {
                    const isClosed = room.status === "ended" || room.status === "cancelled"
                    const roomPath = buildStudioMeetPath(room.code)
                    return (
                      <TableRow key={room.id}>
                        <TableCell className="max-w-[240px]">
                          <p className="truncate font-medium">{room.title}</p>
                          {room.lead && (
                            <p className="truncate text-xs text-muted-foreground">
                              Lead: {room.lead.name}
                            </p>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="inline-flex items-center gap-1.5">
                            <a
                              href={roomPath}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono text-xs text-primary underline-offset-4 hover:underline"
                            >
                              {roomPath}
                            </a>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Copiar link da sala ${room.title}`}
                                  onClick={() => void handleCopyGuestLink(room.code)}
                                  className="size-8"
                                >
                                  <Copy className="size-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Copiar link da reunião</TooltipContent>
                            </Tooltip>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(room.startsAt).toLocaleString("pt-BR", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {room.durationMinutes + room.extendedMinutes} min
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatRetentionLabel(room)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={room.status === "live" ? "default" : "secondary"}>
                            {STATUS_LABEL[room.status] ?? room.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            {(room.recordingStatus || room.transcriptionStatus) && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label={`Assistir gravação e transcrição de ${room.title}`}
                                    onClick={() =>
                                      setRecordingDialogRoom({ code: room.code, title: room.title })
                                    }
                                    className="size-9"
                                  >
                                    <Film className="size-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Assistir, baixar e ver transcrição</TooltipContent>
                              </Tooltip>
                            )}
                            {!isClosed && (
                              <>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      type="button"
                                      size="icon"
                                      aria-label={`Entrar na sala ${room.title}`}
                                      onClick={() => void joinRoom(room.code)}
                                      className="size-9"
                                    >
                                      <Play className="size-4" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Entrar na reunião</TooltipContent>
                                </Tooltip>

                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      aria-label={`Encerrar sala ${room.title}`}
                                      onClick={() => void endRoom(room.code)}
                                      className="size-9 text-destructive hover:text-destructive"
                                    >
                                      <Power className="size-4" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>Encerrar reunião</TooltipContent>
                                </Tooltip>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y rounded-lg border md:hidden">
              {filteredRooms.map((room) => {
                const isClosed = room.status === "ended" || room.status === "cancelled"
                const roomPath = buildStudioMeetPath(room.code)
                return (
                  <div key={room.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{room.title}</p>
                        <p className="truncate font-mono text-xs text-primary">{roomPath}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(room.startsAt).toLocaleString("pt-BR", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}{" "}
                          • {room.durationMinutes + room.extendedMinutes} min
                        </p>
                        {(room.recordingStatus || room.transcriptionStatus) && (
                          <p className="text-xs text-muted-foreground">
                            Retenção: {formatRetentionLabel(room)}
                          </p>
                        )}
                      </div>
                      <Badge variant={room.status === "live" ? "default" : "secondary"} className="shrink-0">
                        {STATUS_LABEL[room.status] ?? room.status}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label={`Copiar link da sala ${room.title}`}
                            onClick={() => void handleCopyGuestLink(room.code)}
                            className="min-h-11 min-w-11"
                          >
                            <Copy className="size-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Copiar link da reunião</TooltipContent>
                      </Tooltip>

                      {(room.recordingStatus || room.transcriptionStatus) && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              aria-label={`Assistir gravação e transcrição de ${room.title}`}
                              onClick={() =>
                                setRecordingDialogRoom({ code: room.code, title: room.title })
                              }
                              className="min-h-11 min-w-11"
                            >
                              <Film className="size-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Assistir, baixar e ver transcrição</TooltipContent>
                        </Tooltip>
                      )}

                      {!isClosed && (
                        <>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                size="icon"
                                aria-label={`Entrar na sala ${room.title}`}
                                onClick={() => void joinRoom(room.code)}
                                className="min-h-11 min-w-11"
                              >
                                <Play className="size-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Entrar na reunião</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Encerrar sala ${room.title}`}
                                onClick={() => void endRoom(room.code)}
                                className="min-h-11 min-w-11 text-destructive hover:text-destructive"
                              >
                                <Power className="size-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Encerrar reunião</TooltipContent>
                          </Tooltip>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}

        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nova sala Studio Meet</DialogTitle>
              <DialogDescription>
                A sala abre 15 minutos antes do início e suporta até 15 participantes simultâneos.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateInstantRoom} className="space-y-4">
              <div className="grid gap-1.5">
                <Label htmlFor="roomTitle">Título da reunião</Label>
                <Input
                  id="roomTitle"
                  placeholder="Ex: Apresentação de plano - João"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="roomDuration">Duração (min)</Label>
                <Input
                  id="roomDuration"
                  type="number"
                  min={15}
                  max={240}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreateOpen(false)}
                  className="min-h-11 sm:min-h-9"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isCreating || !title.trim()}
                  className="min-h-11 sm:min-h-9"
                >
                  {isCreating ? "Criando..." : "Criar sala"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        {teamId && recordingDialogRoom && (
          <StudioMeetRecordingDialog
            open={Boolean(recordingDialogRoom)}
            onOpenChange={(open) => {
              if (!open) setRecordingDialogRoom(null)
            }}
            teamId={teamId}
            supabaseId={supabaseId}
            roomCode={recordingDialogRoom.code}
            roomTitle={recordingDialogRoom.title}
          />
        )}
      </div>
    </TooltipProvider>
  )
}
