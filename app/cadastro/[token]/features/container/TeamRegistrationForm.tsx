"use client"

import Link from "next/link"
import { CircleAlert } from "lucide-react"
import { Alert, AlertDescription } from "@/components/reui/alert"
import { Button } from "@/components/reui/button"
import { focusFirstInvalidField, PersonFields } from "@/components/teams/PersonFields"
import { useTeamRegistration } from "../context/TeamRegistrationContext"

export function TeamRegistrationForm() {
  const { person, errors, message, isSubmitting, setPerson, submit } = useTeamRegistration()

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    focusFirstInvalidField(form, await submit())
  }

  return (
    <form noValidate className="flex flex-col gap-6" onSubmit={handleSubmit}>
      <PersonFields value={person} errors={errors} onChange={setPerson} disabled={isSubmitting} autoFill />
      {message && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Enviando…" : "Enviar cadastro"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Os gestores da equipe veem seus dados para liberar seu acesso. Saiba mais na{" "}
        <Link
          href="/privacy-policy"
          target="_blank"
          className="font-medium text-foreground underline underline-offset-4"
        >
          Política de Privacidade
        </Link>
        .
      </p>
    </form>
  )
}
