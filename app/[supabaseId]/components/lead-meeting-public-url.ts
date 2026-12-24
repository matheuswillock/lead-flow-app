import { API_CLIENT_BASE } from "@/lib/route-map";

export async function getExistingLeadMeetingPublicUrl(input: {
  leadId: string;
  supabaseId: string;
  teamId: string;
}): Promise<string | null> {
  const response = await fetch(`${API_CLIENT_BASE}/leads/${input.leadId}/schedule/share`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      "x-supabase-user-id": input.supabaseId,
      "x-team-id": input.teamId,
    },
  });
  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.isValid) {
    return null;
  }

  return typeof result?.result?.publicUrl === "string" ? result.result.publicUrl : null;
}

export async function getLeadMeetingPublicUrl(input: {
  leadId: string;
  supabaseId: string;
  teamId: string;
}): Promise<string> {
  const response = await fetch(`${API_CLIENT_BASE}/leads/${input.leadId}/schedule/share`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-supabase-user-id": input.supabaseId,
      "x-team-id": input.teamId,
    },
  });
  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.isValid || typeof result?.result?.publicUrl !== "string") {
    throw new Error(
      Array.isArray(result?.errorMessages) && result.errorMessages.length > 0
        ? result.errorMessages.join(", ")
        : "Erro ao gerar link público do agendamento."
    );
  }

  return result.result.publicUrl;
}
