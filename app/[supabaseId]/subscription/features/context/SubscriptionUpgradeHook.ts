'use client';

import { useCallback, useEffect, useState } from 'react';
import { toUserToastMessage } from '@/lib/ui/to-user-toast-message';
import type { ISubscriptionUpgradeService } from '../services/SubscriptionUpgradeService';
import type { CycleUpgradeCheckout, CycleUpgradeOptions } from '../types/subscription-upgrade.types';

export interface UseSubscriptionUpgradeReturn {
  data: CycleUpgradeOptions | null;
  isLoading: boolean;
  error: string | null;
  startUpgrade: (cycle: string) => Promise<CycleUpgradeCheckout>;
}

/** Carrega as opções de upgrade de prazo quando o diálogo abre e inicia o checkout do prazo escolhido. */
export function useSubscriptionUpgrade(
  service: ISubscriptionUpgradeService,
  enabled: boolean
): UseSubscriptionUpgradeReturn {
  const [data, setData] = useState<CycleUpgradeOptions | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let ignore = false;
    setIsLoading(true);
    setError(null);
    service
      .getOptions()
      .then((result) => {
        if (!ignore) setData(result);
      })
      .catch((cause) => {
        if (!ignore) setError(toUserToastMessage(cause));
      })
      .finally(() => {
        if (!ignore) setIsLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [service, enabled]);

  const startUpgrade = useCallback((cycle: string) => service.startUpgrade(cycle), [service]);

  return { data, isLoading, error, startUpgrade };
}
