import { cache } from "react";
import type { Metadata } from "next";
import { scheduleShareUseCase } from "@/app/api/useCases/scheduleShare/ScheduleShareComposition";
import type { PublicMeetingData } from "./features/context/PublicMeetingTypes";
import { PublicMeetingContainer } from "./features/container/PublicMeetingContainer";

const getCachedPublicMeetingData = cache(
  async (token: string): Promise<PublicMeetingData | null> => {
    const output = await scheduleShareUseCase.getPublicShare(token);
    return output.isValid && output.result ? (output.result as PublicMeetingData) : null;
  },
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string; slug: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const data = await getCachedPublicMeetingData(token);

  return {
    title: data?.leadName ? `Corretor Studio - ${data.leadName}` : "Corretor Studio - Reunião",
  };
}

export default async function PublicMeetingPage({
  params,
}: {
  params: Promise<{ token: string; slug: string }>;
}) {
  const { token } = await params;
  const initialData = await getCachedPublicMeetingData(token);

  return <PublicMeetingContainer token={token} initialData={initialData} />;
}
