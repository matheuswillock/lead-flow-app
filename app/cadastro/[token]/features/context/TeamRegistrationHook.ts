"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { validatePersonData, type PersonData, type PersonDataErrors } from "@/lib/teams/team-registration"
import { teamRegistrationService } from "../services/TeamRegistrationService"
import type { ITeamRegistrationService } from "../services/ITeamRegistrationService"
import type { TeamRegistrationStage, TeamRegistrationState } from "./TeamRegistrationTypes"

const EMPTY_PERSON: PersonData = { name: "", phone: "", email: "" }
const HTTP_NOT_FOUND = 404

export function useTeamRegistrationState(
  token: string,
  service: ITeamRegistrationService = teamRegistrationService
): TeamRegistrationState {
  const [stage, setStage] = useState<TeamRegistrationStage>("loading")
  const [accountName, setAccountName] = useState("")
  const [person, setPersonData] = useState<PersonData>(EMPTY_PERSON)
  const [errors, setErrors] = useState<PersonDataErrors>({})
  const [message, setMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const loadInFlight = useRef<string | null>(null)
  const loadedToken = useRef<string | null>(null)
  const submitInFlight = useRef(false)

  const load = useCallback(async () => {
    if (loadInFlight.current === token || loadedToken.current === token) return
    loadInFlight.current = token
    const response = await service.getLink(token)
    loadInFlight.current = null
    if (response.ok) {
      loadedToken.current = token
      setAccountName(response.data.accountName)
      setStage("form")
      return
    }
    setMessage(response.message)
    setStage(response.status === HTTP_NOT_FOUND ? "inactive" : "failed")
  }, [service, token])

  useEffect(() => {
    void load()
  }, [load])

  const reload = useCallback(() => {
    setStage("loading")
    void load()
  }, [load])

  const setPerson = useCallback((next: PersonData) => {
    setPersonData(next)
    setErrors((current) =>
      // Só revalida o que já foi apontado: ninguém é corrigido no meio da primeira digitação.
      Object.keys(current).length > 0 ? validatePersonData(next) : current
    )
  }, [])

  const submit = useCallback(async () => {
    const found = validatePersonData(person)
    setErrors(found)
    if (Object.keys(found).length > 0 || submitInFlight.current) return found

    submitInFlight.current = true
    setIsSubmitting(true)
    setMessage(null)
    try {
      const response = await service.submit(token, person)
      if (response.ok) setStage("sent")
      else if (response.status === HTTP_NOT_FOUND) setStage("inactive")
      else setMessage(response.message)
    } finally {
      submitInFlight.current = false
      setIsSubmitting(false)
    }
    return found
  }, [person, service, token])

  return { stage, accountName, person, errors, message, isSubmitting, setPerson, submit, reload }
}
