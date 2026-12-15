import type { PaymentProviderEnvironment, PaymentProviderKey } from "./types"

export type ProviderCredentialDescriptor = {
  readonly required: boolean
  readonly hint: string
  readonly label: string
  readonly envVarName: string
  readonly fallbackEnvVarNames: readonly string[]
  readonly visibility: "PUBLIC" | "SECRET"
  readonly editable: boolean
}

export type CredentialSource = "backoffice" | "environment" | "missing"

export type CredentialVariableStatus = {
  readonly key: string
  readonly label: string
  readonly envVarName: string
  readonly visibility: "PUBLIC" | "SECRET"
  readonly required: boolean
  readonly source: CredentialSource
  readonly last4: string | null
}

export function getCredentialDescriptors(
  provider: PaymentProviderKey,
  environment: PaymentProviderEnvironment,
): Readonly<Record<string, ProviderCredentialDescriptor>> {
  if (provider === "ASAAS") {
    return {
      API_KEY: {
        required: true,
        hint: "Chave de API da conta Asaas",
        label: "Chave de API",
        envVarName: `ASAAS_${environment}_API_KEY`,
        fallbackEnvVarNames: [`ASAAS_${environment}_API_KEY`, "ASAAS_API_KEY"],
        visibility: "SECRET",
        editable: true,
      },
      WEBHOOK_TOKEN: {
        required: false,
        hint: "Token de validação do webhook",
        label: "Token do webhook",
        envVarName: `ASAAS_${environment}_WEBHOOK_TOKEN`,
        fallbackEnvVarNames: [`ASAAS_${environment}_WEBHOOK_TOKEN`, "ASAAS_WEBHOOK_TOKEN"],
        visibility: "SECRET",
        editable: true,
      },
      WALLET_ID: {
        required: false,
        hint: "Identificador da carteira",
        label: "ID da carteira",
        envVarName: `ASAAS_${environment}_WALLET_ID`,
        fallbackEnvVarNames: [`ASAAS_${environment}_WALLET_ID`, "ASAAS_WALLET_ID"],
        visibility: "PUBLIC",
        editable: false,
      },
    }
  }

  return {
    API_KEY: {
      required: true,
      hint: "Chave de API do Abacate Pay",
      label: "Chave de API",
      envVarName: `ABACATE_PAY_${environment}_API_KEY`,
      fallbackEnvVarNames: [`ABACATE_PAY_${environment}_API_KEY`, "ABACATE_PAY_API_KEY"],
      visibility: "SECRET",
      editable: true,
    },
    WEBHOOK_SECRET: {
      required: true,
      hint: "Segredo de validação do webhook",
      label: "Segredo do webhook",
      envVarName: `ABACATE_PAY_${environment}_WEBHOOK_SECRET`,
      fallbackEnvVarNames: [`ABACATE_PAY_${environment}_WEBHOOK_SECRET`, "ABACATE_PAY_WEBHOOK_SECRET"],
      visibility: "SECRET",
      editable: true,
    },
    WEBHOOK_SECRET_PREVIOUS: {
      required: false,
      hint: "Segredo anterior aceito durante a rotação",
      label: "Segredo anterior do webhook",
      envVarName: `ABACATE_PAY_${environment}_WEBHOOK_SECRET_PREVIOUS`,
      fallbackEnvVarNames: [`ABACATE_PAY_${environment}_WEBHOOK_SECRET_PREVIOUS`],
      visibility: "SECRET",
      editable: false,
    },
    PUBLIC_KEY: {
      required: environment === "DEV",
      hint: environment === "PRODUCTION" ? "Obrigatória para pagamentos com cartão" : "Chave pública da loja",
      label: "Chave pública",
      envVarName: `ABACATE_PAY_${environment}_PUBLIC_KEY`,
      fallbackEnvVarNames: [`ABACATE_PAY_${environment}_PUBLIC_KEY`, "ABACATE_PAY_PUBLIC_KEY"],
      visibility: "PUBLIC",
      editable: true,
    },
  }
}

export function getEditableCredentialDescriptors(
  provider: PaymentProviderKey,
  environment: PaymentProviderEnvironment,
): Array<readonly [string, ProviderCredentialDescriptor]> {
  return Object.entries(getCredentialDescriptors(provider, environment)).filter(
    ([, descriptor]) => descriptor.editable,
  )
}
