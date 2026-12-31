"use client"

import { ListChecks } from "lucide-react"
import type { DialerMailingList } from "@/lib/dialer-provider/contracts"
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

interface DialerListsTabProps {
  readonly lists: readonly DialerMailingList[]
}

export function DialerListsTab({ lists }: DialerListsTabProps) {
  if (lists.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ListChecks className="size-5" />
          </EmptyMedia>
          <EmptyTitle>Nenhum mailing disponível</EmptyTitle>
          <EmptyDescription>
            As listas de contatos vinculadas às campanhas da discadora aparecerão aqui.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const totalContacts = lists.reduce((acc, l) => acc + l.totalContacts, 0)
  const remainingContacts = lists.reduce((acc, l) => acc + l.remainingContacts, 0)
  const activeLists = lists.filter((l) => l.remainingContacts > 0).length

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 divide-y divide-border border-y border-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="flex flex-col gap-1 py-3 sm:pr-4">
          <span className="text-xs text-muted-foreground">Listas vinculadas</span>
          <span className="text-2xl font-bold tabular-nums">{lists.length}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:px-4">
          <span className="text-xs text-muted-foreground">Em discagem</span>
          <span className="text-2xl font-bold tabular-nums">{activeLists}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:px-4">
          <span className="text-xs text-muted-foreground">Total de contatos</span>
          <span className="text-2xl font-bold tabular-nums">{totalContacts}</span>
        </div>
        <div className="flex flex-col gap-1 py-3 sm:pl-4">
          <span className="text-xs text-muted-foreground">Contatos restantes</span>
          <span className="text-2xl font-bold tabular-nums">{remainingContacts}</span>
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="text-center align-middle">Lista</TableHead>
            <TableHead className="text-center align-middle">Completamento</TableHead>
            <TableHead className="text-center align-middle">Contatos</TableHead>
            <TableHead className="text-center align-middle">Discados</TableHead>
            <TableHead className="text-center align-middle">Restantes</TableHead>
            <TableHead className="text-center align-middle">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lists.map((list) => {
            const dialed = Math.max(0, list.totalContacts - list.remainingContacts)
            const pct =
              list.totalContacts > 0 ? Math.round((dialed / list.totalContacts) * 100) : 0
            return (
              <TableRow key={list.id}>
                <TableCell className="text-center align-middle font-medium">{list.name}</TableCell>
                <TableCell className="text-center align-middle">
                  <div className="mx-auto flex w-32 items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs tabular-nums text-muted-foreground">{pct}%</span>
                  </div>
                </TableCell>
                <TableCell className="text-center align-middle tabular-nums">
                  {list.totalContacts}
                </TableCell>
                <TableCell className="text-center align-middle tabular-nums">{dialed}</TableCell>
                <TableCell className="text-center align-middle tabular-nums">
                  {list.remainingContacts}
                </TableCell>
                <TableCell className="text-center align-middle">
                  <Badge variant={list.remainingContacts === 0 ? "warning-light" : "success-light"}>
                    {list.status ?? (list.remainingContacts === 0 ? "Concluída" : "Ativa")}
                  </Badge>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
