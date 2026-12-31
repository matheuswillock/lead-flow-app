"use client"

import { useEffect, useState, type FormEvent } from "react"
import { Activity, KeyRound, RefreshCw, Server, Video } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Input } from "@/components/reui/input"
import { Label } from "@/components/reui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"
import { useBackofficeStudioMeet } from "../context/BackofficeStudioMeetContext"

export function BackofficeStudioMeetContainer() {
  const { config, monitoring, isLoading, isSaving, errorMessage, reload, saveConfig } =
    useBackofficeStudioMeet()

  const [livekitUrl, setLivekitUrl] = useState("")
  const [apiKey, setApiKey] = useState("")
  const [apiSecret, setApiSecret] = useState("")
  const [chunkMinutes, setChunkMinutes] = useState("3")
  const [retentionDays, setRetentionDays] = useState("30")
  const [qualityPreset, setQualityPreset] = useState<"480p" | "720p">("720p")

  useEffect(() => {
    if (config) {
      setLivekitUrl(config.livekitUrl ?? "")
      setApiKey(config.apiKey ?? "")
      setApiSecret("")
      setChunkMinutes(String(config.recordingChunkDurationMinutes ?? 3))
      setRetentionDays(String(config.recordingRetentionDays ?? 30))
      setQualityPreset(config.recordingQualityPreset === "480p" ? "480p" : "720p")
    }
  }, [config])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const ok = await saveConfig({
      livekitUrl: livekitUrl.trim(),
      apiKey: apiKey.trim(),
      apiSecret: apiSecret.trim() || undefined,
      recordingChunkDurationMinutes: Number(chunkMinutes) || 3,
      recordingRetentionDays: Number(retentionDays) || 30,
      recordingQualityPreset: qualityPreset,
    })
    if (ok) {
      setApiSecret("")
    }
  }

  const activeRooms = [...(monitoring?.liveRooms ?? []), ...(monitoring?.scheduledRooms ?? [])]

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Video className="size-5 text-primary" />
            <h1 className="font-display text-2xl font-bold tracking-tight">Studio Meet</h1>
            <Badge variant="secondary">Beta</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Credenciais LiveKit Cloud, salas ativas, minutos consumidos e telemetria WebRTC.
          </p>
        </div>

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
      </header>

      {errorMessage && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {errorMessage}
        </p>
      )}

      <div className="grid grid-cols-2 divide-y rounded-lg border bg-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Salas ao vivo</p>
          <p className="mt-1 text-2xl font-semibold">{monitoring?.liveRooms.length ?? 0}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Salas agendadas</p>
          <p className="mt-1 text-2xl font-semibold">{monitoring?.scheduledRooms.length ?? 0}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Minutos (30 dias)</p>
          <p className="mt-1 text-2xl font-semibold">{monitoring?.totalMinutesLast30Days ?? 0} min</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">RTT / Perda média</p>
          <p className="mt-1 text-2xl font-semibold">
            {monitoring?.averageRttMs !== null && monitoring?.averageRttMs !== undefined
              ? `${monitoring.averageRttMs} ms`
              : "—"}{" "}
            <span className="text-xs font-normal text-muted-foreground">
              ({monitoring?.averagePacketLossPercent ?? 0}% perda)
            </span>
          </p>
        </div>
      </div>

      <Tabs defaultValue="credentials" className="space-y-4">
        <TabsList className="h-auto">
          <TabsTrigger value="credentials" className="min-h-11 sm:min-h-8">
            Credenciais LiveKit
          </TabsTrigger>
          <TabsTrigger value="monitoring" className="min-h-11 sm:min-h-8">
            Monitoramento e Telemetria
          </TabsTrigger>
        </TabsList>

        <TabsContent value="credentials" className="rounded-lg border bg-card p-4 sm:p-6">
          <div className="mb-4 space-y-1">
            <div className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" />
              <h2 className="text-base font-semibold">Credenciais LiveKit Cloud</h2>
            </div>
            <p className="text-xs text-muted-foreground">
              Armazenadas no banco via Backoffice (sem variáveis de ambiente na Vercel). Webhook:{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">/api/webhooks/livekit</code>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="livekitUrl">LiveKit Server URL (WSS)</Label>
              <Input
                id="livekitUrl"
                placeholder="wss://seu-projeto.livekit.cloud"
                value={livekitUrl}
                onChange={(e) => setLivekitUrl(e.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="apiKey">API Key</Label>
              <Input
                id="apiKey"
                placeholder="APIxxxxxxxx"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="apiSecret">
                API Secret {config?.hasApiSecret ? `(atual: ${config.apiSecretPreview})` : ""}
              </Label>
              <Input
                id="apiSecret"
                type="password"
                placeholder={
                  config?.hasApiSecret ? "Deixe em branco para manter o atual" : "Informe o API Secret"
                }
                value={apiSecret}
                onChange={(e) => setApiSecret(e.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="chunkMinutes">Corte da gravação (minutos por chunk)</Label>
              <Input
                id="chunkMinutes"
                type="number"
                min={1}
                max={10}
                value={chunkMinutes}
                onChange={(e) => setChunkMinutes(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Intervalo de fatiamento dos vídeos e áudios enviados para fila (1 a 10 min; padrão 3 min).
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="retentionDays">Retenção dos vídeos salvos (dias)</Label>
              <Input
                id="retentionDays"
                type="number"
                min={1}
                max={365}
                value={retentionDays}
                onChange={(e) => setRetentionDays(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Tempo em que os vídeos permanecem disponíveis para assistir e baixar antes da expiração.
              </p>
            </div>

            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="qualityPreset">Qualidade padrão do vídeo gravado</Label>
              <Select
                value={qualityPreset}
                onValueChange={(value) => setQualityPreset(value === "480p" ? "480p" : "720p")}
              >
                <SelectTrigger id="qualityPreset" className="w-full sm:max-w-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="720p">Padrão HD (720p · 15 fps · ~700 kbps)</SelectItem>
                  <SelectItem value="480p">Econômica (480p · 15 fps · ~450 kbps)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex justify-end sm:col-span-2">
              <Button type="submit" disabled={isSaving || isLoading} className="min-h-11 sm:min-h-9">
                <Server className="size-4" />
                {isSaving ? "Salvando..." : "Salvar configurações"}
              </Button>
            </div>
          </form>
        </TabsContent>

        <TabsContent value="monitoring" className="space-y-6">
          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Salas ativas e agendadas</h2>
            {activeRooms.length === 0 ? (
              <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                Nenhuma sala ativa ou agendada no momento.
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sala</TableHead>
                      <TableHead>Código</TableHead>
                      <TableHead>Organizador</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeRooms.map((room) => (
                      <TableRow key={room.id}>
                        <TableCell className="font-medium">{room.title}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {room.code}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {room.organizer.fullName || room.organizer.email}
                        </TableCell>
                        <TableCell>
                          <Badge variant={room.status === "live" ? "default" : "secondary"}>
                            {room.status === "live" ? "Ao vivo" : "Agendada"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          <section className="space-y-2">
            <div className="flex items-center gap-2">
              <Activity className="size-4 text-primary" />
              <h2 className="text-sm font-semibold">Amostras recentes de qualidade WebRTC</h2>
            </div>
            {!monitoring || monitoring.recentQualitySamples.length === 0 ? (
              <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                Ainda não há amostras de telemetria registradas.
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sala</TableHead>
                      <TableHead>Participante</TableHead>
                      <TableHead>Vídeo</TableHead>
                      <TableHead>RTT</TableHead>
                      <TableHead>Perda</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {monitoring.recentQualitySamples.slice(0, 12).map((sample) => (
                      <TableRow key={sample.id}>
                        <TableCell className="font-medium">{sample.roomTitle}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {sample.participantIdentity}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {sample.resolutionHeight ? `${sample.resolutionHeight}p` : "—"}{" "}
                          {sample.fps ? `@ ${sample.fps}fps` : ""}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {sample.rttMs !== null ? `${sample.rttMs} ms` : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {sample.packetLossPercent !== null ? `${sample.packetLossPercent}%` : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        </TabsContent>
      </Tabs>
    </div>
  )
}
