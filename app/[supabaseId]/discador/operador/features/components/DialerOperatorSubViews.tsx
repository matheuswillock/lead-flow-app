"use client"

import { Activity, BarChart3, Calendar, Phone } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import { useDialerOperatorContext } from "../context/DialerOperatorContext"

export function DialerOperatorSchedulesView() {
  const { schedules, dialPhone } = useDialerOperatorContext()
  const now = new Date()

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calendar className="size-4 text-primary" />
          <h2 className="text-base font-semibold">Meus agendamentos ({schedules.length})</h2>
        </div>
      </div>

      {schedules.length === 0 ? (
        <p className="border-y border-border py-8 text-center text-sm text-muted-foreground">
          Nenhum agendamento pendente na discadora.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-center align-middle">Data e hora</TableHead>
              <TableHead className="text-center align-middle">Contato</TableHead>
              <TableHead className="text-center align-middle">Telefone</TableHead>
              <TableHead className="text-center align-middle">Observação</TableHead>
              <TableHead className="text-center align-middle">Ligar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {schedules.map((item) => {
              const dt = new Date(item.scheduledAt.replace(" ", "T"))
              const overdue = !Number.isNaN(dt.getTime()) && dt < now
              return (
                <TableRow key={item.id}>
                  <TableCell className="text-center align-middle tabular-nums">
                    <span className={overdue ? "font-medium text-destructive" : ""}>
                      {!Number.isNaN(dt.getTime())
                        ? dt.toLocaleString("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : item.scheduledAt}
                    </span>
                    {overdue && (
                      <Badge variant="destructive-light" className="ml-2">
                        vencido
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-center align-middle font-medium">
                    {item.contactName}
                  </TableCell>
                  <TableCell className="text-center align-middle tabular-nums">
                    {item.phone || "—"}
                  </TableCell>
                  <TableCell className="text-center align-middle text-muted-foreground">
                    {item.note ?? "—"}
                  </TableCell>
                  <TableCell className="text-center align-middle">
                    {item.phone ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-9"
                        aria-label={`Ligar para ${item.contactName}`}
                        onClick={() =>
                          void dialPhone(
                            item.phone,
                            typeof item.id === "number" ? item.id : undefined,
                          )
                        }
                      >
                        <Phone className="size-4" />
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
    </section>
  )
}

export function DialerOperatorPerformanceView() {
  const { todayCalls } = useDialerOperatorContext()
  const total = todayCalls.length
  const cpc = todayCalls.filter((c) => c.isDmc).length
  const meetings = todayCalls.filter((c) => c.isConversion).length
  const convPct = cpc > 0 ? Math.round((meetings * 1000) / cpc) / 10 : 0
  const speakingSec = todayCalls.reduce((acc, c) => acc + c.speakingSeconds, 0)
  const mins = Math.floor(speakingSec / 60)

  const cards = [
    { label: "Reuniões agendadas", value: String(meetings) },
    { label: "Conversão sobre CPC", value: `${String(convPct).replace(".", ",")}%` },
    { label: "Ligações realizadas", value: String(total) },
    { label: "CPC", value: String(cpc) },
    { label: "Tempo falado", value: `${mins} min` },
  ]

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <BarChart3 className="size-4 text-primary" />
        <h2 className="text-base font-semibold">Meu desempenho na sessão</h2>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        {cards.map((card) => (
          <div key={card.label} className="rounded-xl border border-border bg-card p-4">
            <div className="text-xs text-muted-foreground">{card.label}</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{card.value}</div>
          </div>
        ))}
      </div>
    </section>
  )
}

export function DialerOperatorLogsView() {
  const { eventLogs } = useDialerOperatorContext()

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Activity className="size-4 text-primary" />
        <h2 className="text-base font-semibold">Registro de eventos da discadora</h2>
      </div>
      {eventLogs.length === 0 ? (
        <p className="border-y border-border py-8 text-center text-sm text-muted-foreground">
          Nenhum evento registrado nesta sessão ainda. Conecte o ramal para acompanhar em tempo real.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card text-xs">
          {eventLogs.map((item) => (
            <li key={item.id} className="flex items-center justify-between px-4 py-2.5">
              <span className="font-medium">{item.label}</span>
              <span className="tabular-nums text-muted-foreground">
                {new Date(item.occurredAt).toLocaleTimeString("pt-BR")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
