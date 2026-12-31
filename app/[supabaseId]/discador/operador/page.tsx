import { DialerFeatureGate } from "../features/components/DialerFeatureGate"
import { DialerOperatorContainer } from "./features/container/DialerOperatorContainer"
import { DialerOperatorProvider } from "./features/context/DialerOperatorContext"

interface DialerOperatorPageProps {
  searchParams?: Promise<{
    origem?: string
  }>
}

export default async function DialerOperatorPage({ searchParams }: DialerOperatorPageProps) {
  const resolvedSearch = searchParams ? await searchParams : undefined
  const initialKeepManual = resolvedSearch?.origem === "lead-card"

  return (
    <DialerFeatureGate>
      <DialerOperatorProvider initialKeepManual={initialKeepManual}>
        <DialerOperatorContainer />
      </DialerOperatorProvider>
    </DialerFeatureGate>
  )
}
