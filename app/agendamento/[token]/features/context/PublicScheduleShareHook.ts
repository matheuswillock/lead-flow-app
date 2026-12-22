"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { publicScheduleShareService } from "../services/PublicScheduleShareService";
import type {
  IPublicScheduleShareActions,
  IPublicScheduleShareState,
} from "./PublicScheduleShareTypes";
import type { PublicScheduleShareData } from "../services/IPublicScheduleShareService";
import { toUserToastMessage } from "@/lib/ui/to-user-toast-message";

export function usePublicScheduleShare(
  token: string,
  initialData?: PublicScheduleShareData | null,
): IPublicScheduleShareState & IPublicScheduleShareActions {
  const [state, setState] = useState<IPublicScheduleShareState>(() => {
    if (initialData) {
      return {
        token,
        status: "ready",
        data: initialData,
        error: null,
        rsvpSubmitting: false,
        rsvpError: null,
      };
    }
    return {
      token,
      status: "loading",
      data: null,
      error: null,
      rsvpSubmitting: false,
      rsvpError: null,
    };
  });
  const retryTimeoutRef = useRef<number | null>(null);
  const openTrackedRef = useRef(false);
  const rsvpIdempotencyRef = useRef<{ response: "yes" | "maybe" | "no"; key: string } | null>(null);

  const trackInteraction = useCallback(async (eventType: "open" | "click") => {
    const key = eventType === "open"
      ? `public-meeting-open:${token}`
      : `public-meeting-click:${token}:${window.crypto.randomUUID()}`;
    if (eventType === "open") {
      if (openTrackedRef.current) return;
      openTrackedRef.current = true;
    }
    try {
      await publicScheduleShareService.recordInteraction(token, eventType, key);
    } catch {
      // Telemetry must not block the public meeting experience.
    }
  }, [token]);

  const clearRetry = useCallback(() => {
    if (retryTimeoutRef.current) {
      window.clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
  }, []);

  const refresh = useCallback(async () => {
    setState((prev) => ({ ...prev, status: prev.data ? prev.status : "loading", error: null }));

    try {
      const data = await publicScheduleShareService.getSchedule(token);
      void trackInteraction("open");
      setState({
        token,
        status: "ready",
        data,
        error: null,
        rsvpSubmitting: false,
        rsvpError: null,
      });

      clearRetry();
      if (!data.joinAllowed) {
        const availableAtMs = new Date(data.availableAt).getTime();
        const now = Date.now();
        const retryInMs = Math.max(5_000, Math.min(30_000, availableAtMs - now));
        retryTimeoutRef.current = window.setTimeout(() => {
          void refresh();
        }, retryInMs);
      }
    } catch (error) {
      clearRetry();
      setState({
        token,
        status: "error",
        data: null,
        error: toUserToastMessage(error),
        rsvpSubmitting: false,
        rsvpError: null,
      });
    }
  }, [clearRetry, token, trackInteraction]);

  const submitRsvp = useCallback(async (response: "yes" | "maybe" | "no") => {
    if (!state.data?.canRespondToRsvp || state.rsvpSubmitting) return;
    const pendingRequest = rsvpIdempotencyRef.current?.response === response
      ? rsvpIdempotencyRef.current
      : { response, key: window.crypto.randomUUID() };
    rsvpIdempotencyRef.current = pendingRequest;
    setState((previous) => ({ ...previous, rsvpSubmitting: true, rsvpError: null }));
    try {
      await publicScheduleShareService.respondToRsvp(token, response, pendingRequest.key);
      rsvpIdempotencyRef.current = null;
      await refresh();
    } catch (error) {
      setState((previous) => ({
        ...previous,
        rsvpError: toUserToastMessage(error),
      }));
    } finally {
      setState((previous) => ({ ...previous, rsvpSubmitting: false }));
    }
  }, [refresh, state.data?.canRespondToRsvp, state.rsvpSubmitting, token]);

  useEffect(() => {
    // Se já temos dados pré-carregados pelo Server Component, agenda apenas o retry
    // para quando o agendamento ainda não estiver disponível (joinAllowed === false).
    if (initialData) {
      void trackInteraction("open");
      if (!initialData.joinAllowed) {
        const availableAtMs = new Date(initialData.availableAt).getTime();
        const now = Date.now();
        const retryInMs = Math.max(5_000, Math.min(30_000, availableAtMs - now));
        retryTimeoutRef.current = window.setTimeout(() => {
          void refresh();
        }, retryInMs);
      }
      return () => { clearRetry(); };
    }
    void refresh();
    return () => {
      clearRetry();
    };
  // Correct deps: on mount only. `initialData` comes from the Server Component
  // (stable), `refresh` and `clearRetry` are stable callbacks.
  }, [initialData, refresh, clearRetry, trackInteraction]);

  return {
    ...state,
    refresh,
    trackInteraction,
    submitRsvp,
  };
}
