type LeadForScheduling = {
  email?: string | null
  closerId?: string | null
}

/**
 * Pré-condições de `studio_schedule_meeting`, validadas antes de chamar o UseCase
 * para devolver ao agente uma mensagem acionável (o que perguntar ao usuário e qual tool chamar).
 */
export function getScheduleMeetingBlocker(
  lead: LeadForScheduling,
  input: { closerId?: string }
): string | null {
  if (!lead.email?.trim()) {
    return (
      "O lead não possui e-mail, e ele é obrigatório para agendar (o convite é enviado a ele). " +
      "Peça o e-mail ao usuário, atualize o lead com studio_update_lead e tente agendar novamente."
    )
  }

  if (!input.closerId && !lead.closerId) {
    return (
      "Informe o closerId: o lead ainda não tem closer. " +
      "Os UUIDs dos closers aparecem em perCloser na resposta de studio_list_available_slots."
    )
  }

  return null
}

export function getUpdateMeetingBlocker(existingSchedule: unknown): string | null {
  if (!existingSchedule) {
    return "Este lead não possui agendamento para atualizar. Use studio_schedule_meeting para criar um."
  }
  return null
}
