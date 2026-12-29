import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import type { LeadResponseDTO } from "@/app/api/v1/leads/DTO/leadResponseDTO";

mock.module("next/navigation", () => ({
  useParams: () => ({ supabaseId: "sup-1" }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/sup-1/crm",
  useRouter: () => ({
    push: () => {},
    replace: () => {},
    prefetch: () => {},
    back: () => {},
    forward: () => {},
    refresh: () => {},
  }),
}));

mock.module("../context/BoardHook", () => ({
  default: () => ({
    leadCardDisplay: {
      name: true,
      id: true,
      entryDate: true,
      meetingInfo: true,
      notes: true,
    },
  }),
}));

mock.module("@/app/[supabaseId]/components/useIsReadOnlyAccess", () => ({
  useIsReadOnlyAccess: () => false,
}));

mock.module("@/app/context/TimezoneContext", () => ({
  useTimezone: () => ({ tz: "America/Sao_Paulo" }),
}));

mock.module("@/app/context/TeamContext", () => ({
  useTeamContext: () => ({ activeTeamId: "team-1" }),
}));

mock.module("@/app/context/FeatureAccessContext", () => ({
  useFeatureAccess: () => ({ hasAccess: () => true }),
}));

const { LeadCard } = await import("./LeadCard");

function buildLead(overrides: Partial<LeadResponseDTO> = {}): LeadResponseDTO {
  return {
    id: "lead-1",
    leadCode: "L-1042",
    name: "Ana Paula Souza",
    email: "ana@example.com",
    phone: "11999999999",
    status: "new_opportunity",
    createdAt: "2026-12-01T12:00:00.000Z",
    updatedAt: "2026-12-20T12:00:00.000Z",
    notes: "Interesse em plano PME",
    assignee: {
      id: "sdr-1",
      fullName: "Carlos SDR",
      email: "carlos@studio.com",
      avatarUrl: null,
    },
    closer: {
      id: "closer-1",
      fullName: "Marina Closer",
      email: "marina@studio.com",
      avatarUrl: null,
    },
    ...overrides,
  } as LeadResponseDTO;
}

afterEach(() => {
  cleanup();
});

describe("LeadCard", () => {
  it("mantém shrink-0, informações completas, ações, SDR e Closer visíveis", () => {
    const { container } = render(
      <LeadCard
        lead={buildLead()}
        columnKey="new_opportunity"
        handleCardClick={() => {}}
        onScheduleMeeting={() => {}}
        attachmentCount={2}
        isOverlay
      />,
    );

    const card = container.firstElementChild;
    expect(card?.className).toContain("shrink-0");

    expect(screen.getByText("Ana Paula Souza")).toBeTruthy();
    expect(screen.getByText("ID: L-1042")).toBeTruthy();
    expect(screen.getByText(/Entrada:/)).toBeTruthy();
    expect(screen.getByText(/Atualizado:/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Agendar Reunião/i })).toBeTruthy();
    expect(screen.getByText("Carlos SDR")).toBeTruthy();
    expect(screen.getByText("Marina Closer")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
  });

  it("exibe badge de alerta 'Remarcar urgente' na coluna no_show", () => {
    render(
      <LeadCard
        lead={buildLead({ status: "no_show", needsReschedule: true })}
        columnKey="no_show"
        handleCardClick={() => {}}
        onScheduleMeeting={() => {}}
        isOverlay
      />,
    );

    expect(screen.getByText("Remarcar urgente")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Reagendar Reunião/i })).toBeTruthy();
  });
});
