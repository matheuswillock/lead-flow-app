'use client';

import { Skeleton } from '@/components/reui/skeleton';

/**
 * O skeleton espelha o layout real (header, abas e a coluna de seções do Resumo, sem cartões)
 * para não gerar flash de reorganização quando os dados chegam.
 */
export function SubscriptionSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>

      <div className="flex gap-1.5 border-b pb-0">
        <Skeleton className="h-9 w-24 rounded-t-lg" />
        <Skeleton className="h-9 w-24 rounded-t-lg" />
      </div>

      <div className="flex w-full max-w-3xl flex-col">
        <div className="flex flex-col gap-3 pb-6">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        {[1, 2, 3].map((key) => (
          <div key={key} className="flex flex-col gap-3 border-t py-6">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}
