import type { Output } from "@/lib/output"

export interface IDialerBridgeTargetsUseCase {
  listActiveTargets(): Promise<Output>
}
