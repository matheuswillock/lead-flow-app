import { getHealthPlanLabel } from "@/lib/healthPlanLabels"
import type { DeletedLeadCard, DeletedLeadCardCustomField, DeletedLeadCardSchedule } from "@/lib/leads/deleted-lead-card"
import { CardEmpty, CardField, CardFieldGrid, CardSection } from "./DeletedLeadCardFields"
import { DeletedLeadPersonLine } from "./DeletedLeadPerson"
import { formatSaoPauloDateTime } from "./deletedLeadRules"
import { EMPTY_TEXT, formatBrl, formatDay, formatLeadPhone, meetingTypeLabel } from "./deletedLeadText"

function yesNo(value: boolean): string {
  return value ? "Sim" : "Não"
}

function customFieldText(value: DeletedLeadCardCustomField["value"]): string {
  if (value === null) return EMPTY_TEXT
  if (typeof value === "boolean") return yesNo(value)
  if (Array.isArray(value)) return value.join(", ")
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDay(value) : String(value)
}

/** Aba "Dados", na mesma ordem e com os mesmos rótulos do card do CRM. */
export function DeletedLeadCardData({ card }: { card: DeletedLeadCard }) {
  const { fields } = card
  return (
    <div className="flex flex-col gap-5">
      <CardFieldGrid>
        <CardField label="Nome Completo" value={card.name} />
        <CardField label="Telefone" value={fields.phone ? formatLeadPhone(fields.phone) : null} />
        <CardField label="E-mail" value={fields.email} />
        <CardField label={card.kind === "studio" ? "CNPJ" : "CPF ou CNPJ"} value={fields.document} />
        <CardField label={card.kind === "studio" ? "Razão Social" : "Empresa"} value={fields.companyName} />
        {card.kind === "studio" ? <StudioFields card={card} /> : null}
        <CardField label="Observações Adicionais" value={fields.notes} wide />
        <CardField label="SDR responsável" value={card.sdr ? <DeletedLeadPersonLine {...card.sdr} /> : null} />
        <CardField label="Closer" value={card.closer ? <DeletedLeadPersonLine {...card.closer} /> : null} />
      </CardFieldGrid>

      {card.customFields.length > 0 ? (
        <CardSection title={card.kind === "studio" ? "Campos personalizados" : "Qualificação"}>
          <CardFieldGrid>
            {card.customFields.map((field, index) => (
              <CardField key={`${index}-${field.label}`} label={field.label} value={customFieldText(field.value)} />
            ))}
          </CardFieldGrid>
        </CardSection>
      ) : null}

      <ScheduleSection card={card} />
      <OutcomeSections card={card} />
    </div>
  )
}

function StudioFields({ card: { fields } }: { card: DeletedLeadCard }) {
  return (
    <>
      <CardField label="Idades dos Beneficiários" value={fields.ages} />
      <CardField label="Indicação" value={yesNo(fields.isReferral)} />
      {fields.isReferral ? (
        <>
          <CardField label="Nome de quem indicou" value={fields.referrerName} />
          <CardField label="Telefone de quem indicou" value={fields.referrerPhone ? formatLeadPhone(fields.referrerPhone) : null} />
        </>
      ) : null}
      <CardField label="Qual o plano de saúde?" value={getHealthPlanLabel(fields.currentHealthPlan)} />
      <CardField label="Valor Atual" value={fields.currentValue === null ? null : formatBrl(fields.currentValue)} />
      <CardField label="Hospital Referência" value={fields.referenceHospital} />
      <CardField label="Existe algum tratamento em andamento?" value={fields.currentTreatment} wide />
    </>
  )
}

function ScheduleSection({ card }: { card: DeletedLeadCard }) {
  const { meeting, schedules } = card
  return (
    <CardSection
      title={meeting.isPreSchedule ? "Pré-agendamento" : "Agendamento"}
      hint={meeting.isPreSchedule ? "O lead aguardava transferência quando foi excluído." : undefined}
    >
      {schedules.length === 0 ? <CardEmpty>Nenhum agendamento.</CardEmpty> : null}
      {schedules.map((schedule) => (
        <ScheduleFields key={schedule.id} schedule={schedule} />
      ))}
      {card.kind === "studio" && schedules.length > 0 ? (
        <CardFieldGrid>
          <CardField label="Reunião realizada" value={meeting.held === null ? null : yesNo(meeting.held === "yes")} />
          <CardField label="Presença confirmada" value={yesNo(meeting.presenceConfirmed)} />
        </CardFieldGrid>
      ) : null}
    </CardSection>
  )
}

function ScheduleFields({ schedule }: { schedule: DeletedLeadCardSchedule }) {
  return (
    <CardFieldGrid>
      <CardField label="Data/hora" value={formatSaoPauloDateTime(schedule.date)} />
      <CardField label="Tipo" value={schedule.type ? meetingTypeLabel(schedule.type) : null} />
      <CardField label="Título" value={schedule.title} />
      <CardField label="Link" value={schedule.link} />
      {schedule.durationMinutes !== null ? <CardField label="Duração" value={`${schedule.durationMinutes} min`} /> : null}
      {schedule.noShowCount > 0 ? <CardField label="Faltas" value={schedule.noShowCount} /> : null}
      {schedule.extraGuests.length > 0 ? <CardField label="Convidados" value={schedule.extraGuests.join(", ")} wide /> : null}
      <CardField label="Observações da reunião" value={schedule.notes} wide />
      {schedule.canceled ? (
        <CardField label="Cancelado" value={schedule.cancelReason ? `Sim. Motivo: ${schedule.cancelReason}` : "Sim"} wide />
      ) : null}
    </CardFieldGrid>
  )
}

/** Retorno, perda, venda, contrato e entrevista: só aparecem quando existem. */
function OutcomeSections({ card }: { card: DeletedLeadCard }) {
  const { fields, interview } = card
  const hasSale = fields.ticket !== null || fields.contractDueDate !== null || Boolean(fields.soldPlan)
  return (
    <>
      {fields.followUpAt || fields.followUpNotes ? (
        <CardSection title="Retorno agendado">
          <CardFieldGrid>
            <CardField label="Retorno em" value={fields.followUpAt ? formatSaoPauloDateTime(fields.followUpAt) : null} />
            <CardField label="Observações do retorno" value={fields.followUpNotes} wide />
          </CardFieldGrid>
        </CardSection>
      ) : null}
      {fields.lossReason || fields.lossReasonDetails ? (
        <CardSection title="Perda">
          <CardFieldGrid>
            <CardField label="Motivo" value={fields.lossReason} />
            <CardField label="Detalhes" value={fields.lossReasonDetails} wide />
          </CardFieldGrid>
        </CardSection>
      ) : null}
      {interview ? (
        <CardSection title="Entrevista com a administradora">
          <CardFieldGrid>
            <CardField label="Data/hora" value={formatSaoPauloDateTime(interview.scheduledAt)} />
            <CardField label="Administradora" value={interview.administratorName} />
            <CardField label="Observações da entrevista" value={interview.notes} wide />
          </CardFieldGrid>
        </CardSection>
      ) : null}
      {hasSale ? (
        <CardSection title="Venda">
          <CardFieldGrid>
            <CardField label="Ticket (Valor Vendido)" value={fields.ticket === null ? null : formatBrl(fields.ticket)} />
            <CardField label="Data de Vigência do Contrato" value={fields.contractDueDate ? formatDay(fields.contractDueDate) : null} />
            <CardField label="Plano vendido" value={getHealthPlanLabel(fields.soldPlan)} />
          </CardFieldGrid>
        </CardSection>
      ) : null}
      {card.contracts.map((contract) => (
        <CardSection key={contract.id} title="Contrato fechado">
          <CardFieldGrid>
            <CardField label="Fechado em" value={formatDay(contract.finalizedAt)} />
            <CardField label="Início da vigência" value={formatDay(contract.startsAt)} />
            <CardField label="Valor" value={formatBrl(contract.amount)} />
            <CardField label="Operadora" value={contract.operator} />
            <CardField label="Plano" value={contract.productName} />
            <CardField label="Observações do contrato" value={contract.notes} wide />
          </CardFieldGrid>
        </CardSection>
      ))}
    </>
  )
}
