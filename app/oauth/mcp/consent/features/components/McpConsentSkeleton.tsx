"use client";

import { Card } from "@/components/reui/card";
import { Separator } from "@/components/reui/separator";
import { Skeleton } from "@/components/reui/skeleton";

export function McpConsentSkeleton() {
  return (
    <main className="flex min-h-svh w-full items-center justify-center bg-background p-4 sm:p-6 md:p-10">
      <Card className="w-full max-w-5xl overflow-hidden rounded-2xl border-border bg-card p-0 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <div className="flex flex-col justify-between gap-8 border-b border-border bg-surface-1 p-6 sm:p-8 lg:border-r lg:border-b-0">
            <div className="flex flex-col gap-5">
              <div className="flex items-center gap-3">
                <Skeleton className="size-11 rounded-full" />
                <Skeleton className="size-4 rounded-sm" />
                <Skeleton className="size-11 rounded-full" />
              </div>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-7 w-full" />
                <Skeleton className="h-7 w-4/5" />
              </div>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-11/12" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5">
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3.5 w-48" />
              </div>
              <Skeleton className="size-11 rounded-md" />
            </div>
          </div>

          <div className="flex flex-col">
            <div className="flex flex-1 flex-col gap-6 p-6 sm:p-8">
              <div className="flex flex-col gap-3">
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-5 w-64" />
                <Skeleton className="h-5 w-72" />
              </div>

              <div className="flex flex-col gap-3">
                <Skeleton className="h-3.5 w-12" />
                <Skeleton className="h-11 w-full rounded-lg" />
                <Skeleton className="h-11 w-full rounded-lg" />
              </div>

              <Separator />

              <div className="flex flex-col gap-3">
                <Skeleton className="h-5 w-52" />
                <Skeleton className="h-11 w-full rounded-md" />
                <div className="flex flex-col gap-2 rounded-xl border border-border p-2">
                  <Skeleton className="h-12 w-full rounded-lg" />
                  <Skeleton className="h-12 w-full rounded-lg" />
                </div>
              </div>
            </div>

            <Separator />

            <div className="flex flex-col-reverse gap-3 px-6 py-4 sm:flex-row sm:px-8">
              <Skeleton className="h-11 flex-1 rounded-md" />
              <Skeleton className="h-11 flex-1 rounded-2xl" />
            </div>
          </div>
        </div>
      </Card>
    </main>
  );
}
