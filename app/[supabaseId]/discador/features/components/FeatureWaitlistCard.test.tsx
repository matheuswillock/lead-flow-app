import { afterEach, describe, expect, it, mock } from "bun:test"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { FeatureWaitlistCard } from "./FeatureWaitlistCard"
import type { FeatureWaitlistStatusData } from "../context/FeatureWaitlistTypes"

afterEach(cleanup)

const STATUS_FIXTURE: FeatureWaitlistStatusData = {
  feature: {
    id: "feat-discador",
    slug: "discador",
    name: "Discador",
    description: "Discador nativo integrado ao CRM.",
  },
  requester: {
    name: "Matheus",
    email: "matheuswillock@gmail.com",
    phone: "11983709790",
    teamName: "Meu studio",
    accountName: "Matheus",
    role: "master",
  },
  isJoined: false,
  entry: null,
}

describe("FeatureWaitlistCard", () => {
  it("renderiza o mesmo seletor de país com máscara brasileira no campo de telefone", () => {
    const onChangeContactPhone = mock(() => {})

    render(
      <FeatureWaitlistCard
        status={STATUS_FIXTURE}
        isLoading={false}
        isSubmitting={false}
        errorMessage={null}
        contactPhone="11983709790"
        contactPhoneCountry="BR"
        notes=""
        onChangeContactPhone={onChangeContactPhone}
        onChangeContactPhoneCountry={() => {}}
        onChangeNotes={() => {}}
        onSubmit={() => {}}
        onRetry={() => {}}
      />
    )

    const phoneInput = screen.getByLabelText("WhatsApp / Telefone de contato (opcional)") as HTMLInputElement
    expect(phoneInput.value).toBe("(11) 98370-9790")
    expect(screen.getByRole("combobox")).toBeTruthy()

    fireEvent.change(phoneInput, { target: { value: "(11) 98888-7777" } })
    expect(onChangeContactPhone).toHaveBeenCalledWith("11988887777")
  })
})
