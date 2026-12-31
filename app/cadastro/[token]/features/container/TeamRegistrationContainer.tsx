"use client"

import { Button } from "@/components/reui/button"
import { useTeamRegistration } from "../context/TeamRegistrationContext"
import { TeamRegistrationForm } from "./TeamRegistrationForm"
import { TeamRegistrationShell } from "./TeamRegistrationShell"
import { TeamRegistrationSkeleton } from "./TeamRegistrationSkeleton"

function Heading({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-semibold text-balance">{title}</h1>
      <p className="text-base text-muted-foreground">{children}</p>
    </div>
  )
}

function StageContent() {
  const { stage, accountName, person, message, reload } = useTeamRegistration()
  switch (stage) {
    case "loading":
      return <TeamRegistrationSkeleton />
    case "inactive":
      return <Heading title="Este link não está mais ativo">Peça um novo link para quem convidou você.</Heading>
    case "failed":
      return (
        <>
          <Heading title="Não foi possível abrir o cadastro">{message}</Heading>
          <Button variant="outline" size="lg" onClick={reload}>
            Tentar de novo
          </Button>
        </>
      )
    case "sent":
      return (
        <div role="status" className="flex flex-col gap-6">
          <Heading title="Cadastro enviado">
            O gestor da equipe vai conferir seus dados. Quando o acesso for liberado, você recebe um e-mail em{" "}
            <strong className="font-semibold break-words text-foreground">{person.email.trim().toLowerCase()}</strong> para
            criar sua senha.
          </Heading>
          <p className="text-sm text-muted-foreground">
            Não chegou? Veja a caixa de spam ou fale com quem enviou o link.
          </p>
        </div>
      )
    case "form":
      return (
        <>
          <Heading title={accountName ? `Seu cadastro na equipe de ${accountName}` : "Seu cadastro na equipe"}>
            Preencha seus dados para pedir acesso ao sistema da corretora.
          </Heading>
          <TeamRegistrationForm />
        </>
      )
  }
}

export function TeamRegistrationContainer() {
  return (
    <TeamRegistrationShell>
      <StageContent />
    </TeamRegistrationShell>
  )
}
