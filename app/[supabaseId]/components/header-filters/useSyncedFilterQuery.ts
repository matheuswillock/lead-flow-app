"use client";

import * as React from "react";
import type { FilterQuery } from "@/components/reui/filters/filters-types";

interface UseSyncedFilterQueryOptions<TState> {
  state: TState;
  toQuery: (state: TState) => FilterQuery;
  fromQuery: (query: FilterQuery, currentState: TState) => TState;
  serializeState: (state: TState) => string;
  onStateChange: (nextState: TState) => void;
}

/**
 * Keeps an interactive ReUI FilterQuery synchronized with a domain's typed state.
 * Preserves in-progress draft rules while the user selects operators/values,
 * and re-hydrates when the state changes externally (e.g. presets or clear all).
 */
export function useSyncedFilterQuery<TState>({
  state,
  toQuery,
  fromQuery,
  serializeState,
  onStateChange,
}: UseSyncedFilterQueryOptions<TState>) {
  const [query, setQuery] = React.useState<FilterQuery>(() => toQuery(state));
  const lastEmittedKeyRef = React.useRef<string>(serializeState(state));
  const stateRef = React.useRef(state);
  stateRef.current = state;

  const currentKey = serializeState(state);

  React.useEffect(() => {
    if (currentKey === lastEmittedKeyRef.current) return;
    lastEmittedKeyRef.current = currentKey;
    setQuery(toQuery(stateRef.current));
  }, [currentKey, toQuery]);

  const handleQueryChange = React.useCallback(
    (nextQuery: FilterQuery) => {
      setQuery(nextQuery);
      const nextState = fromQuery(nextQuery, stateRef.current);
      const nextKey = serializeState(nextState);
      if (nextKey !== lastEmittedKeyRef.current) {
        lastEmittedKeyRef.current = nextKey;
        onStateChange(nextState);
      }
    },
    [fromQuery, onStateChange, serializeState]
  );

  return { query, handleQueryChange };
}
