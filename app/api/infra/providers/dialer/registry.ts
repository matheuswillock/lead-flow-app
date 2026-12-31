import { createDialerProviderResolver } from "@/lib/dialer-provider/provider-resolver"
import {
  ThreeCPlusDialerProvider,
  type ThreeCPlusDialerProviderDeps,
} from "./ThreeCPlusDialerProvider"

export const DIALER_PROVIDER_KEYS = {
  THREECPLUS: "threecplus",
} as const

export const resolveDialerProvider = createDialerProviderResolver<ThreeCPlusDialerProviderDeps>({
  [DIALER_PROVIDER_KEYS.THREECPLUS]: (deps) => new ThreeCPlusDialerProvider(deps),
})
