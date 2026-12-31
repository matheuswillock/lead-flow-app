import type { TeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { DialerAgentProxyRequest } from "@/lib/dialer-provider/contracts"
import type { Output } from "@/lib/output"

export interface DialLeadInput {
  readonly leadId: string
}

export interface UpsertDialerLeadInput {
  readonly leadId?: string | null
  readonly name: string
  readonly phone: string
  readonly email?: string | null
  readonly notes?: string | null
}

export interface SyncDialerQualificationInput {
  readonly leadId?: string | null
  readonly phone?: string | null
  readonly callId?: string | null
  readonly qualificationName?: string | null
  readonly isConversion?: boolean
  readonly scheduleAt?: string | null
  readonly note?: string | null
}

export interface IDialerOperatorUseCase {
  getSession(access: TeamAccess): Promise<Output>
  getStatus(access: TeamAccess): Promise<Output>
  proxyAction(access: TeamAccess, request: DialerAgentProxyRequest): Promise<Output>
  dialLead(access: TeamAccess, input: DialLeadInput): Promise<Output>
  findLeadByPhone(access: TeamAccess, phone: string): Promise<Output>
  upsertLead(access: TeamAccess, input: UpsertDialerLeadInput): Promise<Output>
  getRecordingAccess(access: TeamAccess, callIdOrSid: string): Promise<Output>
  syncQualificationToLead(access: TeamAccess, input: SyncDialerQualificationInput): Promise<Output>
}
