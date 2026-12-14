export interface InvoicePdfCustomerAddress {
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}

export interface InvoicePdfCustomer {
  name: string;
  email: string;
  cpfCnpj?: string | null;
  phone?: string | null;
  address?: InvoicePdfCustomerAddress | null;
}

export interface InvoicePdfBillingSummary {
  basePrice: number;
  extraTeamsPrice: number;
  extraUsersPrice: number;
  billableTeams: number;
  billableUsers: number;
  totalTeamSlots: number;
  usedTeamSlots: number;
  totalUserSlots: number;
  usedUserSlots: number;
  hasUnlimitedUsers: boolean;
  totalPrice: number;
}

export interface InvoicePdfSubscriptionInfo {
  id?: string | null;
  status?: string | null;
  cycleLabel?: string | null;
  nextDueDate?: string | null;
  startedAt?: string | null;
  description?: string | null;
  creditCard?: {
    brand?: string | null;
    last4?: string | null;
  } | null;
}

export interface InvoicePdfInvoiceInfo {
  id: string;
  invoiceNumber?: string | null;
  status: string;
  value: number;
  dueDate: string;
  paymentDate?: string | null;
  description: string;
  billingType: string;
}

export interface InvoicePdfDocumentInput {
  invoice: InvoicePdfInvoiceInfo;
  customer: InvoicePdfCustomer;
  subscription: InvoicePdfSubscriptionInfo | null;
  billingSummary: InvoicePdfBillingSummary | null;
  generatedAt?: Date;
}

export interface IInvoicePdfService {
  generate(input: InvoicePdfDocumentInput): Promise<Uint8Array>;
}
