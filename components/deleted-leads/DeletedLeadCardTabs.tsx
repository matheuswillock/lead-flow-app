import { Badge } from "@/components/reui/badge"
import type { DeletedLeadCard, DeletedLeadCardActivity } from "@/lib/leads/deleted-lead-card"
import { CardEmpty, CardSection } from "./DeletedLeadCardFields"
import { formatSaoPauloDateTime } from "./deletedLeadRules"
import { formatBrl, formatDay, formatFileSize } from "./deletedLeadText"

const CONTACT_LABELS: Readonly<Record<string, string>> = {
  call: "Ligação",
  whatsapp: "WhatsApp",
  email: "E-mail",
  meeting: "Reunião",
  visit: "Visita",
  missed: "Contato sem resposta",
}

const OUTCOME_LABELS: Readonly<Record<string, string>> = {
  answered: "Atendeu",
  no_answer: "Não atendeu",
  voicemail: "Caixa postal",
  callback: "Ligará de volta",
  replied: "Respondeu",
  seen_no_reply: "Viu sem responder",
  not_delivered: "Não entregue",
  opened: "Abriu",
  not_opened: "Não abriu",
  attended: "Compareceu",
  no_show: "Faltou",
  rescheduled: "Remarcou",
}

const ITEM_CLASS = "flex flex-col gap-1 rounded-md border border-border p-3 text-sm"
const TEXT_CLASS = "whitespace-pre-line [overflow-wrap:anywhere]"

export function CardTags({ card }: { card: DeletedLeadCard }) {
  if (card.tags.length === 0) return <CardEmpty>Nenhuma tag neste lead.</CardEmpty>
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Tags do lead">
      {card.tags.map((tag) => (
        <li key={tag.id}>
          <Badge variant="outline" className="gap-1.5">
            <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: tag.color }} />
            {tag.name}
          </Badge>
        </li>
      ))}
    </ul>
  )
}

function contactMoment(activity: DeletedLeadCardActivity): string {
  if (!activity.contactDate) return formatSaoPauloDateTime(activity.createdAt)
  return activity.contactTime ? `${formatDay(activity.contactDate)} ${activity.contactTime}` : formatDay(activity.contactDate)
}

export function CardContacts({ card }: { card: DeletedLeadCard }) {
  const contacts = card.activities.filter((activity) => CONTACT_LABELS[activity.type] !== undefined)
  if (contacts.length === 0) return <CardEmpty>Nenhum contato registrado.</CardEmpty>
  return (
    <ul className="flex flex-col gap-2" aria-label="Contatos com o lead">
      {contacts.map((contact) => (
        <li key={contact.id} className={ITEM_CLASS}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">{CONTACT_LABELS[contact.type]}</span>
            {contact.outcome && OUTCOME_LABELS[contact.outcome] ? <Badge variant="secondary">{OUTCOME_LABELS[contact.outcome]}</Badge> : null}
          </div>
          <span className="text-xs text-muted-foreground">
            {contactMoment(contact)}
            {contact.durationMinutes ? ` · ${contact.durationMinutes} min` : ""}
            {contact.author ? ` · ${contact.author.name}` : ""}
          </span>
          {contact.body ? <p className={TEXT_CLASS}>{contact.body}</p> : null}
        </li>
      ))}
    </ul>
  )
}

export function CardDocuments({ card }: { card: DeletedLeadCard }) {
  return (
    <div className="flex flex-col gap-5">
      <CardSection title="Anexos">
        {card.attachments.length === 0 ? <CardEmpty>Nenhum anexo.</CardEmpty> : null}
        <ul className="flex flex-col gap-2">
          {card.attachments.map((file) => (
            <li key={file.id} className={ITEM_CLASS}>
              {file.url ? (
                <a
                  href={file.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-fit font-medium text-primary underline-offset-4 [overflow-wrap:anywhere] hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {file.fileName}
                </a>
              ) : (
                <span className="font-medium [overflow-wrap:anywhere]">{file.fileName}</span>
              )}
              <span className="text-xs text-muted-foreground">
                {formatFileSize(file.fileSize)} · {formatSaoPauloDateTime(file.uploadedAt)}
              </span>
            </li>
          ))}
        </ul>
      </CardSection>
      <CardSection title="Documentos solicitados">
        {card.documentRequests.length === 0 ? <CardEmpty>Nenhum documento solicitado.</CardEmpty> : null}
        <ul className="flex flex-col gap-2">
          {card.documentRequests.map((request) => (
            <li key={request.id} className={ITEM_CLASS}>
              <span className="text-xs text-muted-foreground">Pedido em {formatSaoPauloDateTime(request.createdAt)}</span>
              {request.message ? <p className={TEXT_CLASS}>{request.message}</p> : null}
              <ul className="flex flex-col gap-1">
                {request.items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      {item.name}
                      {item.isRequired ? "" : " (opcional)"}
                    </span>
                    <Badge variant={item.received ? "success-light" : "outline"}>{item.received ? "Recebido" : "Pendente"}</Badge>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </CardSection>
    </div>
  )
}

export function CardQuotes({ card }: { card: DeletedLeadCard }) {
  if (card.quotes.length === 0) return <CardEmpty>Nenhuma cotação vinculada.</CardEmpty>
  return (
    <ul className="flex flex-col gap-2" aria-label="Cotações do lead">
      {card.quotes.map((quote) => (
        <li key={quote.id} className={ITEM_CLASS}>
          <span className="font-medium [overflow-wrap:anywhere]">{quote.name}</span>
          <span className="text-xs text-muted-foreground">
            {formatSaoPauloDateTime(quote.createdAt)}
            {quote.lives !== null ? ` · ${quote.lives} ${quote.lives === 1 ? "vida" : "vidas"}` : ""}
            {quote.minPrice !== null ? ` · a partir de ${formatBrl(quote.minPrice)}` : ""}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function CardForms({ card }: { card: DeletedLeadCard }) {
  if (card.forms.length === 0) return <CardEmpty>Nenhum formulário respondido.</CardEmpty>
  return (
    <ul className="flex flex-col gap-3" aria-label="Formulários respondidos">
      {card.forms.map((form) => (
        <li key={form.id} className={ITEM_CLASS}>
          <span className="font-medium">{form.name}</span>
          <span className="text-xs text-muted-foreground">{formatSaoPauloDateTime(form.sentAt)}</span>
          <dl className="mt-2 flex flex-col gap-2">
            {form.answers.map((answer) => (
              <div key={answer.id}>
                <dt className="text-xs font-medium text-muted-foreground">{answer.question}</dt>
                <dd className={TEXT_CLASS}>{answer.value}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  )
}
