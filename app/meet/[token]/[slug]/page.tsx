import type { Metadata } from "next";
import { scheduleShareUseCase } from "@/app/api/useCases/scheduleShare/ScheduleShareComposition";
import type { PublicMeetingData } from "./features/context/PublicMeetingTypes";
import { PublicMeetingContainer } from "./features/container/PublicMeetingContainer";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string; slug: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const output = await scheduleShareUseCase.getPublicShare(token);
  const data = output.isValid && output.result ? (output.result as PublicMeetingData) : null;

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
  const output = await scheduleShareUseCase.getPublicShare(token);
  const initialData: PublicMeetingData | null =
    output.isValid && output.result ? (output.result as PublicMeetingData) : null;

  return <PublicMeetingContainer token={token} initialData={initialData} />;
}
