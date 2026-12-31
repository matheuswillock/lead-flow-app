/**
 * Escopo da lixeira do backoffice. A mesma feature atende as duas telas:
 * - client: leads de estúdio dos times de um cliente (página do cliente, com coluna de time);
 * - crm: leads do próprio backoffice (kind=backoffice).
 */
export type BackofficeDeletedLeadsScope = { kind: "client"; masterId: string } | { kind: "crm" }
