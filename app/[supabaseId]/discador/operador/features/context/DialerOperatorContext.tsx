"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useTeamContext } from "@/app/context/TeamContext"
import { toast } from "@/components/smoothui/toast"
import type { DialerAgentLiveStatus } from "@/lib/dialer-provider/contracts"
import type { DialerRealtimeEvent } from "@/lib/dialer-provider/realtime-topic"
import {
  JsSipWebphoneClient,
  type DialerAudioDevicePreferences,
  type DialerAudioStatus,
} from "@/lib/dialer-provider/sip-client"
import { createSupabaseBrowser } from "@/lib/supabase/browser"
import { shouldSkipRealtimeSubscribe } from "@/lib/supabase/realtime-guard"
import { dialerOperatorService } from "../services/DialerOperatorService"
import type { IDialerOperatorService } from "../services/IDialerOperatorService"
import type {
  DialerOperatorCallHistoryItem,
  DialerOperatorContextValue,
  DialerOperatorEventLogItem,
  DialerOperatorLeadData,
  DialerOperatorScheduleItem,
  DialerOperatorSessionData,
  DialerOperatorSubView,
  DialerOperatorWorkBreakInterval,
} from "./DialerOperatorTypes"
import {
  mapAgentCalls,
  mapAgentSchedules,
  mapWorkBreakIntervals,
} from "./dialerOperatorMappers"

const DialerOperatorContext = createContext<DialerOperatorContextValue | undefined>(undefined)

function readStoredAudioDevices(): DialerAudioDevicePreferences {
  if (typeof window === "undefined") {
    return { micDeviceId: null, speakerDeviceId: null }
  }
  const mic = window.localStorage.getItem("dialer:preferred-mic-device")
  const speaker = window.localStorage.getItem("dialer:preferred-speaker-device")
  return {
    micDeviceId: mic && mic !== "default" ? mic : null,
    speakerDeviceId: speaker && speaker !== "default" ? speaker : null,
  }
}

interface DialerOperatorProviderProps {
  readonly children: ReactNode
  readonly service?: IDialerOperatorService
  readonly initialKeepManual?: boolean
}

export function DialerOperatorProvider({
  children,
  service = dialerOperatorService,
  initialKeepManual = false,
}: DialerOperatorProviderProps) {
  const { activeTeamId } = useTeamContext()
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [session, setSession] = useState<DialerOperatorSessionData | null>(null)
  const [status, setStatus] = useState<DialerAgentLiveStatus | null>(null)
  const [audioStatus, setAudioStatus] = useState<DialerAudioStatus>("disconnected")
  const [audioMuted, setAudioMuted] = useState(false)
  const [audioMessage, setAudioMessage] = useState<string | null>(null)
  const [matchedLead, setMatchedLead] = useState<DialerOperatorLeadData | null>(null)
  const [isLoadingLead, setIsLoadingLead] = useState(false)
  const [keepManualModeOnFinish, setKeepManualModeOnFinish] = useState(initialKeepManual)
  const [eventLogs, setEventLogs] = useState<DialerOperatorEventLogItem[]>([])
  const [activeSubView, setActiveSubView] = useState<DialerOperatorSubView>("auto")
  const [workBreakIntervals, setWorkBreakIntervals] = useState<DialerOperatorWorkBreakInterval[]>([])
  const [schedules, setSchedules] = useState<DialerOperatorScheduleItem[]>([])
  const [todayCalls, setTodayCalls] = useState<DialerOperatorCallHistoryItem[]>([])
  const [currentBreakName, setCurrentBreakName] = useState<string | null>(null)
  const [currentBreakMinutes, setCurrentBreakMinutes] = useState(0)
  const [activeCallPhone, setActiveCallPhone] = useState<string | null>(null)
  const [activeRecordingCallId, setActiveRecordingCallId] = useState<string | null>(null)
  const [activeRecordingUrl, setActiveRecordingUrl] = useState<string | null>(null)
  const [loadingRecordingCallId, setLoadingRecordingCallId] = useState<string | null>(null)

  const webphoneRef = useRef<JsSipWebphoneClient | null>(null)
  const inFlightTeamRef = useRef<string | null>(null)
  const loadedTeamRef = useRef<string | null>(null)

  const appendLog = useCallback((label: string) => {
    setEventLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label,
        occurredAt: new Date().toISOString(),
      },
      ...prev.slice(0, 29),
    ])
  }, [])

  useEffect(() => {
    const client = new JsSipWebphoneClient()
    webphoneRef.current = client
    const unsubscribe = client.subscribe((next) => {
      setAudioStatus(next.status)
      setAudioMuted(next.muted)
      setAudioMessage(next.message)
    })
    return () => {
      unsubscribe()
      client.disconnect()
      webphoneRef.current = null
    }
  }, [])

  const connectAudio = useCallback(async () => {
    if (!session?.sipConfig || !webphoneRef.current) return
    await webphoneRef.current.connect(session.sipConfig, readStoredAudioDevices())
  }, [session?.sipConfig])

  const setAudioDevices = useCallback((devices: DialerAudioDevicePreferences) => {
    webphoneRef.current?.setAudioDevices(devices)
  }, [])

  const disconnectAudio = useCallback(() => {
    webphoneRef.current?.disconnect()
  }, [])

  const toggleMute = useCallback(() => {
    webphoneRef.current?.setMuted(!audioMuted)
  }, [audioMuted])

  const sendDtmf = useCallback((digit: string) => {
    webphoneRef.current?.sendDtmf(digit)
  }, [])

  const refreshSession = useCallback(async () => {
    if (!activeTeamId) return
    if (inFlightTeamRef.current === activeTeamId) return

    inFlightTeamRef.current = activeTeamId
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const data = await service.getSession(activeTeamId)
      setSession(data)
      setStatus(data.status ?? null)
      loadedTeamRef.current = activeTeamId
      if (data.enabled && data.sipConfig && webphoneRef.current) {
        void webphoneRef.current.connect(data.sipConfig, readStoredAudioDevices())
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Não foi possível carregar a discadora."
      setErrorMessage(message)
    } finally {
      inFlightTeamRef.current = null
      setIsLoading(false)
    }
  }, [activeTeamId, service])

  useEffect(() => {
    if (!activeTeamId) {
      setIsLoading(false)
      return
    }
    if (loadedTeamRef.current === activeTeamId) return
    void refreshSession()
  }, [activeTeamId, refreshSession])

  useEffect(() => {
    if (!activeTeamId || !session?.enabled || !session.realtimeTopic) return
    if (shouldSkipRealtimeSubscribe()) return

    const supabase = createSupabaseBrowser()
    if (!supabase) return

    const channel = supabase
      .channel(session.realtimeTopic)
      .on("broadcast", { event: "*" }, ({ payload }: { payload?: unknown }) => {
        const evt = payload as DialerRealtimeEvent | undefined
        if (!evt) return
        appendLog(`Evento: ${evt.type}`)

        if (evt.type === "seat_revoked" || evt.type === "team_dialer_toggled") {
          webphoneRef.current?.disconnect()
          void refreshSession()
          return
        }

        if (evt.agentState) {
          setStatus((prev) =>
            prev
              ? {
                  ...prev,
                  state: evt.agentState ?? prev.state,
                  callSid: evt.externalCallSid ?? prev.callSid,
                  campaignId: evt.externalCampaignId ?? prev.campaignId,
                }
              : null,
          )
        }

        if (activeTeamId) {
          void service
            .getStatus(activeTeamId)
            .then((fresh) => setStatus(fresh))
            .catch(() => null)
        }
      })
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [activeTeamId, appendLog, refreshSession, service, session?.enabled, session?.realtimeTopic])

  const runAction = useCallback(
    async (
      fn: () => Promise<void>,
      successMsg?: string,
    ): Promise<boolean> => {
      if (!activeTeamId || isSubmitting) return false
      setIsSubmitting(true)
      try {
        await fn()
        if (successMsg) {
          toast.success(successMsg)
        }
        const fresh = await service.getStatus(activeTeamId).catch(() => null)
        if (fresh) setStatus(fresh)
        return true
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : "Não foi possível concluir a operação."
        toast.error(msg)
        return false
      } finally {
        setIsSubmitting(false)
      }
    },
    [activeTeamId, isSubmitting, service],
  )

  const loginCampaign = useCallback(
    (campaignId: number, mode: "dialer" | "manual" = "manual") =>
      runAction(async () => {
        await service.executeProxy(activeTeamId!, {
          method: "POST",
          path: "agent/login",
          body: { campaign: campaignId, mode },
        })
        appendLog(`Conectado à campanha ${campaignId}`)
      }, "Conectado à campanha com sucesso."),
    [activeTeamId, appendLog, runAction, service],
  )

  const logoutCampaign = useCallback(
    () =>
      runAction(async () => {
        await service.executeProxy(activeTeamId!, {
          method: "POST",
          path: "agent/logout",
        })
        setKeepManualModeOnFinish(false)
        appendLog("Desconectado da campanha")
      }, "Sessão da campanha encerrada."),
    [activeTeamId, appendLog, runAction, service],
  )

  const toggleManualMode = useCallback(
    (enter: boolean) =>
      runAction(async () => {
        await service.executeProxy(activeTeamId!, {
          method: "POST",
          path: enter ? "agent/manual_call/enter" : "agent/manual_call/exit",
        })
        setKeepManualModeOnFinish(enter)
        appendLog(enter ? "Modo manual ativado" : "Modo automático retomado")
      }),
    [activeTeamId, appendLog, runAction, service],
  )

  const dialPhone = useCallback(
    (phone: string, scheduleId?: number) =>
      runAction(async () => {
        const digits = phone.replace(/\D/g, "")
        setActiveCallPhone(digits)
        await service.executeProxy(activeTeamId!, {
          method: "POST",
          path: "agent/manual_call/dial",
          body: { phone: digits, ...(scheduleId ? { schedule_id: scheduleId } : {}) },
        })
        appendLog(`Discagem manual iniciada (${digits.slice(-4)})`)
      }, "Ligação iniciada."),
    [activeTeamId, appendLog, runAction, service],
  )

  const hangupCall = useCallback(
    () =>
      runAction(async () => {
        const callId = status?.callId ?? status?.callSid
        if (!callId) return
        await service.executeProxy(activeTeamId!, {
          method: "POST",
          path: `agent/call/${callId}/hangup`,
        })
        appendLog("Ligação encerrada")
      }),
    [activeTeamId, appendLog, runAction, service, status?.callId, status?.callSid],
  )

  const qualifyCall = useCallback(
    (input: {
      callId: string
      qualificationId: number
      note?: string
      scheduleAt?: string
      schedulePhone?: string
      isManual?: boolean
    }) =>
      runAction(async () => {
        const path = input.isManual
          ? `agent/manual_call/${input.callId}/qualify`
          : `agent/call/${input.callId}/qualify`
        await service.executeProxy(activeTeamId!, {
          method: "POST",
          path,
          body: {
            qualification: input.qualificationId,
            ...(input.note ? { note: input.note } : {}),
            ...(input.scheduleAt ? { schedule_at: input.scheduleAt } : {}),
            ...(input.schedulePhone ? { phone: input.schedulePhone } : {}),
          },
        })
        // Quando originado de clique no card do lead, mantém o modo manual sem seguir fluxo automático.
        const matchedQual = (session?.qualifications ?? []).find(
          (q) => q.id === input.qualificationId,
        )
        await service.syncQualificationToLead(activeTeamId!, {
          leadId: matchedLead?.id ?? null,
          phone: activeCallPhone ?? matchedLead?.phone ?? null,
          callId: input.callId,
          qualificationName: matchedQual?.name ?? null,
          isConversion: matchedQual?.isConversion ?? false,
          scheduleAt: input.scheduleAt ?? null,
          note: input.note ?? null,
        })
        appendLog("Ligação qualificada")
      }, "Ligação qualificada com sucesso."),
    [activeCallPhone, activeTeamId, appendLog, matchedLead?.id, matchedLead?.phone, runAction, service, session?.qualifications],
  )

  const enterWorkBreak = useCallback(
    (intervalId: number, name?: string, minutes?: number) =>
      runAction(async () => {
        if (name) setCurrentBreakName(name)
        if (typeof minutes === "number") setCurrentBreakMinutes(minutes)
        await service.executeProxy(activeTeamId!, {
          method: "POST",
          path: "agent/work_break",
          body: { work_break_interval_id: intervalId },
        })
        appendLog(`Pausa iniciada${name ? `: ${name}` : ""}`)
      }, "Pausa iniciada."),
    [activeTeamId, appendLog, runAction, service],
  )

  const exitWorkBreak = useCallback(
    () =>
      runAction(async () => {
        await service.executeProxy(activeTeamId!, {
          method: "POST",
          path: "agent/work_break/exit",
        })
        setCurrentBreakName(null)
        setCurrentBreakMinutes(0)
        appendLog("Retornou da pausa")
      }, "Pausa encerrada."),
    [activeTeamId, appendLog, runAction, service],
  )

  const refreshWaitingData = useCallback(async () => {
    if (!activeTeamId || !session?.enabled) return
    const [breaksRaw, schedulesRaw, callsRaw] = await Promise.all([
      service
        .executeProxy(activeTeamId, { method: "GET", path: "agent/work_break_intervals" })
        .catch(() => []),
      service
        .executeProxy(activeTeamId, {
          method: "GET",
          path: "agent/schedules",
          query: { per_page: 100 },
        })
        .catch(() => []),
      service
        .executeProxy(activeTeamId, {
          method: "GET",
          path: "agent/calls",
          query: { per_page: 50 },
        })
        .catch(() => []),
    ])
    setWorkBreakIntervals(mapWorkBreakIntervals(breaksRaw))
    setSchedules(mapAgentSchedules(schedulesRaw))
    setTodayCalls(mapAgentCalls(callsRaw))
  }, [activeTeamId, service, session?.enabled])

  useEffect(() => {
    if (session?.enabled && status?.state && status.state !== "offline") {
      void refreshWaitingData()
    }
  }, [refreshWaitingData, session?.enabled, status?.state])

  const loadRecording = useCallback(
    async (callIdOrSid: string) => {
      if (!activeTeamId) return
      setLoadingRecordingCallId(callIdOrSid)
      try {
        const res = await service.getRecordingAccess(activeTeamId, callIdOrSid)
        setActiveRecordingCallId(callIdOrSid)
        setActiveRecordingUrl(res.url)
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Gravação indisponível para esta ligação.",
        )
      } finally {
        setLoadingRecordingCallId(null)
      }
    },
    [activeTeamId, service],
  )

  const clearRecording = useCallback(() => {
    setActiveRecordingCallId(null)
    setActiveRecordingUrl(null)
  }, [])

  const lookupLeadByPhone = useCallback(
    async (phone: string) => {
      if (!activeTeamId) return
      setIsLoadingLead(true)
      try {
        const found = await service.findLeadByPhone(activeTeamId, phone)
        setMatchedLead(found)
      } catch {
        setMatchedLead(null)
      } finally {
        setIsLoadingLead(false)
      }
    },
    [activeTeamId, service],
  )

  const saveLead = useCallback(
    async (input: {
      leadId?: string | null
      name: string
      phone: string
      email?: string | null
      notes?: string | null
    }) => {
      if (!activeTeamId || isSubmitting) return false
      setIsSubmitting(true)
      try {
        const saved = await service.upsertLead(activeTeamId, input)
        setMatchedLead(saved)
        toast.success("Ficha do lead salva com sucesso.")
        return true
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Não foi possível salvar a ficha do lead.",
        )
        return false
      } finally {
        setIsSubmitting(false)
      }
    },
    [activeTeamId, isSubmitting, service],
  )

  return (
    <DialerOperatorContext.Provider
      value={{
        isLoading,
        isSubmitting,
        errorMessage,
        session,
        status,
        audioStatus,
        audioMuted,
        audioMessage,
        matchedLead,
        isLoadingLead,
        keepManualModeOnFinish,
        eventLogs,
        activeSubView,
        setActiveSubView,
        qualifications: session?.qualifications ?? [],
        workBreakIntervals,
        schedules,
        todayCalls,
        currentBreakName,
        currentBreakMinutes,
        activeCallPhone,
        activeRecordingCallId,
        activeRecordingUrl,
        loadingRecordingCallId,
        loadRecording,
        clearRecording,
        refreshWaitingData,
        refreshSession,
        connectAudio,
        setAudioDevices,
        disconnectAudio,
        toggleMute,
        sendDtmf,
        loginCampaign,
        logoutCampaign,
        toggleManualMode,
        dialPhone,
        hangupCall,
        qualifyCall,
        enterWorkBreak,
        exitWorkBreak,
        lookupLeadByPhone,
        saveLead,
      }}
    >
      {children}
    </DialerOperatorContext.Provider>
  )
}

export function useDialerOperatorContext(): DialerOperatorContextValue {
  const ctx = useContext(DialerOperatorContext)
  if (!ctx) {
    throw new Error("useDialerOperatorContext deve ser utilizado dentro de DialerOperatorProvider")
  }
  return ctx
}
