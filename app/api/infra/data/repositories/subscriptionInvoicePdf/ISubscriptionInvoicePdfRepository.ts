export interface BillingCustomerAddressRecord {
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}

export interface BillingCustomerRecord {
  name: string;
  email: string;
  cpfCnpj?: string | null;
  phone?: string | null;
  address?: BillingCustomerAddressRecord | null;
}

export interface ISubscriptionInvoicePdfRepository {
  findBillingCustomerBySupabaseId(supabaseId: string): Promise<BillingCustomerRecord | null>;
}
