"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { Radio } from "lucide-react"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"

export interface DialerSectionTabDefinition {
  readonly value: string
  readonly label: string
  readonly description: string
}

interface DialerSectionTabsShellProps {
  readonly title: string
  readonly subtitle: string
  readonly basePath: string
  readonly tabs: readonly DialerSectionTabDefinition[]
}

export function DialerSectionTabsShell({
  title,
  subtitle,
  basePath,
  tabs,
}: DialerSectionTabsShellProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestedTab = searchParams.get("tab")
  const activeTab =
    tabs.some((tab) => tab.value === requestedTab) && requestedTab
      ? requestedTab
      : tabs[0]?.value ?? ""

  return (
    <div className="flex w-full flex-col gap-6 px-4 py-6 md:px-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(nextTab) => {
          router.replace(`${basePath}?tab=${encodeURIComponent(nextTab)}`)
        }}
        className="w-full"
      >
        <TabsList className="flex flex-wrap gap-1 min-h-11">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="min-h-10">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {tabs.map((tab) => (
          <TabsContent key={tab.value} value={tab.value} className="mt-4">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Radio className="size-5" />
                </EmptyMedia>
                <EmptyTitle>{tab.label}</EmptyTitle>
                <EmptyDescription>{tab.description}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
