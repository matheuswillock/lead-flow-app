"use client"

import { Tags } from "lucide-react"
import type { DialerQualification } from "@/lib/dialer-provider/contracts"
import { Badge } from "@/components/reui/badge"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"

interface DialerQualificationsTabProps {
  readonly qualifications: readonly DialerQualification[]
}

export function DialerQualificationsTab({ qualifications }: DialerQualificationsTabProps) {
  if (qualifications.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Tags className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Nenhuma qualificação cadastrada</EmptyTitle>
          <EmptyDescription>
            As tabulações configuradas na discadora aparecerão aqui.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const dmcCount = qualifications.filter((q) => q.isDmc).length
  const convCount = qualifications.filter((q) => q.isConversion).length
  const activeCount = qualifications.filter((q) => q.active).length

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 divide-y divide-border border-y border-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="flex flex-col gap-1 py-3 sm:pr-4">
          <span className="text-xs text-muted-foreground">Total de tabulações</span>
          <span className="text-2xl font-bold tabular-nums">{qualifications.length}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:px-4">
          <span className="text-xs text-muted-foreground">Ativas</span>
          <span className="text-2xl font-bold tabular-nums">{activeCount}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:px-4">
          <span className="text-xs text-muted-foreground">Marcadas como CPC</span>
          <span className="text-2xl font-bold tabular-nums">{dmcCount}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:pl-4">
          <span className="text-xs text-muted-foreground">Conversão / Reunião</span>
          <span className="text-2xl font-bold tabular-nums text-emerald-600">{convCount}</span>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-center align-middle">Qualificação</TableHead>
            <TableHead className="text-center align-middle">DMC</TableHead>
            <TableHead className="text-center align-middle">Conversão</TableHead>
            <TableHead className="text-center align-middle">Situação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {qualifications.map((q) => (
            <TableRow key={q.id}>
              <TableCell className="text-center align-middle font-medium">{q.name}</TableCell>
              <TableCell className="text-center align-middle">
                <Badge variant={q.isDmc ? "info-light" : "outline"} className={q.isDmc ? "text-info" : ""}>
                  {q.isDmc ? "Sim" : "Não"}
                </Badge>
              </TableCell>
              <TableCell className="text-center align-middle">
                <Badge variant={q.isConversion ? "success-light" : "outline"}>
                  {q.isConversion ? "Sim" : "Não"}
                </Badge>
              </TableCell>
              <TableCell className="text-center align-middle">
                <Badge variant={q.active ? "success-light" : "outline"}>
                  {q.active ? "Ativa" : "Inativa"}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
