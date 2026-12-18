"use client";

import { PublicMeetingContextProvider, usePublicMeetingContext } from "../context/PublicMeetingContext";
import type { PublicMeetingData } from "../context/PublicMeetingTypes";
import { PublicMeetingView } from "@/app/agendamento/[token]/features/components/PublicMeetingView";

export function PublicMeetingContainer({
  token,
  initialData,
}: {
  token: string;
  initialData: PublicMeetingData | null;
}) {
  return (
    <PublicMeetingContextProvider token={token} initialData={initialData}>
      <PublicMeetingViewFromContext />
    </PublicMeetingContextProvider>
  );
}

function PublicMeetingViewFromContext() {
  const {
    status,
    data,
    error,
    refresh,
    trackInteraction,
    submitRsvp,
    rsvpSubmitting,
    rsvpError,
  } = usePublicMeetingContext();
  return (
    <PublicMeetingView
      status={status}
      data={data}
      error={error}
      onRetry={refresh}
      onInteraction={trackInteraction}
      onRsvp={submitRsvp}
      rsvpSubmitting={rsvpSubmitting}
      rsvpError={rsvpError}
    />
  );
}
