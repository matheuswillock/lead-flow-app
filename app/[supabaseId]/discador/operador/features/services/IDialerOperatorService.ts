import type { DialerAgentLiveStatus, DialerAgentProxyRequest } from "@/lib/dialer-provider/contracts"
import type {
  DialerOperatorLeadData,
  DialerOperatorSessionData,
} from "../context/DialerOperatorTypes"

export interface IDialerOperatorService {
  getSession(teamId: string): Promise<DialerOperatorSessionData>
  getStatus(teamId: string): Promise<DialerAgentLiveStatus>
  executeProxy(teamId: string, request: DialerAgentProxyRequest): Promise<unknown>
  findLeadByPhone(teamId: string, phone: string): Promise<DialerOperatorLeadData | null>
  upsertLead(
    teamId: string,
    input: {
      leadId?: string | null
      name: string
      phone: string
      email?: string | null
      notes?: string | null
    },
  ): Promise<DialerOperatorLeadData>
  getRecordingAccess(teamId: string, callIdOrSid: string): Promise<{ readonly url: string }>
  syncQualificationToLead(
    teamId: string,
    input: {
      readonly leadId?: string | null
      readonly phone?: string | null
      readonly callId?: string | null
      readonly qualificationName?: string | null
      readonly isConversion?: boolean
      readonly scheduleAt?: string | null
      readonly note?: string | null
    },
  ): Promise<void>
}
