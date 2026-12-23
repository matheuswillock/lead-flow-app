"use client"

import * as React from "react"
import { useParams } from "next/navigation"
import useBoardContext from "@/app/[supabaseId]/board/features/context/BoardHook"
import type { Lead } from "@/app/[supabaseId]/board/features/context/BoardTypes"
import {
  ScheduleMeetingDialog,
  type ScheduleMeetingSuccessPayload,
} from "@/app/[supabaseId]/board/features/container/ScheduleMeetingDialog"
import LeadDialog from "@/app/[supabaseId]/components/LeadDialog"
import { useTeamContext } from "@/app/context/TeamContext"
import { TaskFormDialog, type TaskCreatedPayload } from "@/components/task-form-dialog"
import type { TaskItem } from "@/components/task-card"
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
import { Separator } from "@/components/reui/separator"
import { Skeleton } from "@/components/reui/skeleton"
import { formatIntimezone, parseDateKeyToUtc } from "@/lib/dates"
import { cn } from "@/lib/utils"
import { CalendarDayEventsDialog } from "../components/CalendarDayEventsDialog"
import { CalendarDayGrid } from "../components/CalendarDayGrid"
import { CalendarEventDetailDialog } from "../components/CalendarEventDetailDialog"
import { CalendarMonthGrid } from "../components/CalendarMonthGrid"
import { CalendarToolbar } from "../components/CalendarToolbar"
import { CalendarWeekGrid } from "../components/CalendarWeekGrid"
import { useCalendarContext } from "../context/CalendarContext"
import type { CalendarDisplayItem } from "../context/CalendarTypes"
import { EVENT_VARIANT_CLASSES, getCloserLabel } from "../utils/calendarHelpers"

export function CalendarContainer() {
  const params = useParams()
  const supabaseId = params.supabaseId as string | undefined
  const { activeTeamId } = useTeamContext()
  const {
    data,
    user,
    userLoading,
    open: leadDialogOpen,
    setOpen: setLeadDialogOpen,
    selected: selectedLead,
    handleCardClick,
    refreshLeads,
    finalizeContract,
    patchLead,
  } = useBoardContext()

  const {
    viewMode,
    selectedDateKey,
    tz,
    isLoading,
    tasksLoading,
    closersById,
    itemsByDateKey,
    refreshTasks,
    handleCancelSchedule,
  } = useCalendarContext()

  const [selectedItem, setSelectedItem] =
    React.useState<CalendarDisplayItem | null>(null)
  const [detailDialogOpen, setDetailDialogOpen] = React.useState(false)
  const [dayModalDateKey, setDayModalDateKey] = React.useState<string | null>(
    null
  )

  const [leadPickerOpen, setLeadPickerOpen] = React.useState(false)
  const [leadPickerQuery, setLeadPickerQuery] = React.useState("")
  const [leadToSchedule, setLeadToSchedule] = React.useState<Lead | null>(null)
  const [scheduleDialogMode, setScheduleDialogMode] = React.useState<
    "create" | "reschedule"
  >("create")
  const [scheduleDialogOpen, setScheduleDialogOpen] = React.useState(false)

  const [cancelDialogOpen, setCancelDialogOpen] = React.useState(false)
  const [leadToCancel, setLeadToCancel] = React.useState<Lead | null>(null)
  const [cancelingSchedule, setCancelingSchedule] = React.useState(false)

  const [taskDialogOpen, setTaskDialogOpen] = React.useState(false)
  const [taskDialogLead, setTaskDialogLead] = React.useState<Lead | null>(null)
  const [editingTask, setEditingTask] = React.useState<TaskItem | null>(null)

  const allLeads = React.useMemo(() => Object.values(data).flat(), [data])

  const closers = React.useMemo(() => {
    const list = user?.usersAssociated ?? []
    return list.filter((closer) => (closer.functions || []).includes("CLOSER"))
  }, [user])

  const leadPickerCandidates = React.useMemo(() => {
    const query = leadPickerQuery.trim().toLowerCase()
    return allLeads
      .filter((lead) => lead.status !== "contract_finalized")
      .filter((lead) => {
        if (!query) return true
        return (
          lead.name.toLowerCase().includes(query) ||
          lead.leadCode.toLowerCase().includes(query)
        )
      })
  }, [allLeads, leadPickerQuery])

  const handleSelectItem = React.useCallback((item: CalendarDisplayItem) => {
    setSelectedItem(item)
    setDetailDialogOpen(true)
  }, [])

  const handleScheduleSuccess = React.useCallback(
    async (payload?: ScheduleMeetingSuccessPayload) => {
      if (payload) {
        patchLead?.(payload.leadId, {
          status: payload.status,
          meetingDate: payload.meetingDate,
          meetingTitle: payload.meetingTitle,
          meetingNotes: payload.meetingNotes,
          meetingLink: payload.meetingLink,
          closerId: payload.closerId,
          meetingPresenceConfirmed: false,
          meetingPresenceConfirmedAt: null,
        })
      }
      await refreshLeads()
    },
    [patchLead, refreshLeads]
  )

  const handleConfirmCancelSchedule = async () => {
    if (!leadToCancel || cancelingSchedule) return
    setCancelingSchedule(true)
    try {
      const ok = await handleCancelSchedule(leadToCancel)
      if (ok) {
        setCancelDialogOpen(false)
        setLeadToCancel(null)
      }
    } finally {
      setCancelingSchedule(false)
    }
  }

  const mobileSelectedDayItems = itemsByDateKey.get(selectedDateKey) ?? []
  const mobileSelectedDayLabel = React.useMemo(
    () =>
      formatIntimezone(
        parseDateKeyToUtc(selectedDateKey, tz),
        "EEEE, dd 'de' MMMM",
        tz
      ),
    [selectedDateKey, tz]
  )

  return (
    <div className="flex min-h-0 h-full w-full max-w-full flex-1 flex-col gap-4 overflow-x-hidden p-3 sm:p-4">
      {/* Main Untitled UI Calendar Shell */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card">
        <CalendarToolbar onOpenSchedulePicker={() => setLeadPickerOpen(true)} />

        {isLoading || tasksLoading ? (
          <div className="flex flex-1 flex-col gap-3 border-t border-border p-4">
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: 7 }).map((_, idx) => (
                <Skeleton key={idx} className="h-6 w-full rounded-md" />
              ))}
            </div>
            <div className="grid flex-1 grid-cols-7 gap-2">
              {Array.from({ length: 35 }).map((_, idx) => (
                <Skeleton key={idx} className="h-24 w-full rounded-md" />
              ))}
            </div>
          </div>
        ) : viewMode === "month" ? (
          <>
            <CalendarMonthGrid
              onSelectItem={handleSelectItem}
              onShowMoreForDay={(dateKey) => setDayModalDateKey(dateKey)}
            />
            {/* Mobile selected-day agenda list */}
            <div className="flex flex-col gap-2 border-t border-border bg-muted/15 p-3 sm:hidden">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold capitalize text-foreground">
                  {mobileSelectedDayLabel}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {mobileSelectedDayItems.length}{" "}
                  {mobileSelectedDayItems.length === 1
                    ? "compromisso"
                    : "compromissos"}
                </span>
              </div>
              {mobileSelectedDayItems.length === 0 ? (
                <p className="py-2 text-xs text-muted-foreground">
                  Nenhum compromisso para este dia.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {mobileSelectedDayItems.map((item) => {
                    const variantStyle = EVENT_VARIANT_CLASSES[item.variant]
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectItem(item)}
                        className={cn(
                          "flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium",
                          variantStyle.pill,
                          item.isCanceled && "line-through opacity-65"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "size-2 shrink-0 rounded-full",
                              variantStyle.dot
                            )}
                          />
                          <span className="truncate">{item.title}</span>
                        </span>
                        <span className="shrink-0 tabular-nums opacity-75">
                          {item.timeLabel}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        ) : viewMode === "week" ? (
          <CalendarWeekGrid onSelectItem={handleSelectItem} />
        ) : (
          <CalendarDayGrid
            onSelectItem={handleSelectItem}
            onOpenSchedulePicker={() => setLeadPickerOpen(true)}
          />
        )}
      </div>

      {/* Event Details Dialog */}
      <CalendarEventDetailDialog
        item={selectedItem}
        open={detailDialogOpen}
        onOpenChange={setDetailDialogOpen}
        onOpenLead={(lead) => handleCardClick(lead)}
        onRescheduleLead={(lead) => {
          setLeadToSchedule(lead)
          setScheduleDialogMode("reschedule")
          setScheduleDialogOpen(true)
        }}
        onRequestCancelLead={(lead) => {
          setLeadDialogOpen(false)
          setLeadToCancel(lead)
          setCancelDialogOpen(true)
        }}
        onEditTask={(selectedTask) => {
          const lead = allLeads.find((l) => l.id === selectedTask.leadId)
          if (!lead) return
          setEditingTask(selectedTask)
          setTaskDialogLead(lead)
          setTaskDialogOpen(true)
        }}
      />

      {/* Day Events Overflow Dialog */}
      <CalendarDayEventsDialog
        dateKey={dayModalDateKey}
        open={dayModalDateKey !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setDayModalDateKey(null)
        }}
        onSelectItem={handleSelectItem}
      />

      {/* Lead Dialog */}
      <LeadDialog
        open={leadDialogOpen && !cancelDialogOpen}
        setOpen={setLeadDialogOpen}
        lead={selectedLead}
        user={user}
        userLoading={userLoading}
        refreshLeads={refreshLeads}
        finalizeContract={finalizeContract}
        patchLead={patchLead}
      />

      {/* Lead Picker Dialog for New Meeting / Task */}
      <Dialog open={leadPickerOpen} onOpenChange={setLeadPickerOpen}>
        <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Selecionar lead</DialogTitle>
            <DialogDescription>
              Agendar reunião ou criar tarefa
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-1 flex-col gap-3 overflow-hidden">
            <Input
              value={leadPickerQuery}
              onChange={(event) => setLeadPickerQuery(event.target.value)}
              placeholder="Buscar por nome ou ID"
            />
            <div className="flex-1 overflow-y-auto rounded-md border border-border">
              {leadPickerCandidates.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground">
                  Nenhum lead encontrado.
                </div>
              ) : (
                leadPickerCandidates.map((lead, idx) => {
                  const closerLabel = getCloserLabel(lead, closersById)
                  return (
                    <React.Fragment key={lead.id}>
                      {idx > 0 && <Separator />}
                      <div className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-sm">
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {lead.name}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            ID: {lead.leadCode} · Closer: {closerLabel}
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="max-lg:h-11"
                            onClick={() => {
                              setLeadToSchedule(lead)
                              setScheduleDialogMode("create")
                              setLeadPickerOpen(false)
                              setScheduleDialogOpen(true)
                            }}
                          >
                            Reunião
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="max-lg:h-11"
                            onClick={() => {
                              setEditingTask(null)
                              setTaskDialogLead(lead)
                              setLeadPickerOpen(false)
                              setTaskDialogOpen(true)
                            }}
                          >
                            Tarefa
                          </Button>
                        </div>
                      </div>
                    </React.Fragment>
                  )
                })
              )}
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              className="max-lg:h-11"
              onClick={() => setLeadPickerOpen(false)}
            >
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {leadToSchedule && (
        <ScheduleMeetingDialog
          open={scheduleDialogOpen}
          onOpenChange={(nextOpen) => {
            setScheduleDialogOpen(nextOpen)
            if (!nextOpen) {
              setLeadToSchedule(null)
              setScheduleDialogMode("create")
            }
          }}
          lead={leadToSchedule}
          onScheduleSuccess={handleScheduleSuccess}
          closers={closers}
          teamMembers={user?.usersAssociated ?? []}
          mode={scheduleDialogMode}
        />
      )}

      <Dialog
        open={cancelDialogOpen}
        onOpenChange={(nextOpen) => {
          setCancelDialogOpen(nextOpen)
          if (!nextOpen) {
            setLeadToCancel(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Cancelar agenda</DialogTitle>
            <DialogDescription>
              Deseja cancelar a agenda atual ou reagendar a reunião? Ao
              confirmar o cancelamento, o card será atualizado para o status de
              Nova oportunidade.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="max-lg:h-11"
              onClick={() => {
                if (!leadToCancel) return
                setCancelDialogOpen(false)
                setLeadToSchedule(leadToCancel)
                setScheduleDialogMode("reschedule")
                setScheduleDialogOpen(true)
              }}
            >
              Reagendar
            </Button>
            <Button
              variant="destructive"
              className="max-lg:h-11"
              disabled={cancelingSchedule}
              onClick={handleConfirmCancelSchedule}
            >
              {cancelingSchedule ? "Cancelando..." : "Cancelar agenda"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {taskDialogLead && supabaseId && activeTeamId && (
        <TaskFormDialog
          open={taskDialogOpen}
          onOpenChange={(next) => {
            setTaskDialogOpen(next)
            if (!next) {
              setTaskDialogLead(null)
              setEditingTask(null)
            }
          }}
          leadId={taskDialogLead.id}
          leadName={taskDialogLead.name}
          teamMembers={user?.usersAssociated ?? []}
          supabaseId={supabaseId}
          activeTeamId={activeTeamId}
          initialData={
            editingTask
              ? {
                  taskId: editingTask.id,
                  title: editingTask.title,
                  taskType: editingTask.taskType,
                  body: editingTask.body,
                  isUrgent: editingTask.isUrgent,
                  startAt: editingTask.startAt,
                  endAt: editingTask.endAt,
                  assigneeProfileIds: editingTask.assignees.map(
                    (a) => a.profileId
                  ),
                }
              : null
          }
          onSuccess={(_payload: TaskCreatedPayload) => {
            void refreshTasks()
          }}
        />
      )}
    </div>
  )
}
