import type { PersonData, PersonDataErrors } from "@/lib/teams/team-registration"

export type TeamRegistrationStage = "loading" | "form" | "sent" | "inactive" | "failed"

export type TeamRegistrationState = {
  stage: TeamRegistrationStage
  accountName: string
  person: PersonData
  errors: PersonDataErrors
  /** Motivo de não ter aberto ou enviado, já em texto para a pessoa. */
  message: string | null
  isSubmitting: boolean
  setPerson: (person: PersonData) => void
  /** Devolve os erros para a tela levar o cursor ao campo certo. */
  submit: () => Promise<PersonDataErrors>
  reload: () => void
}
