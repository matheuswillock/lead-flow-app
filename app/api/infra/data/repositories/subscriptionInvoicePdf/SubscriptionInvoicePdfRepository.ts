import { prisma } from "@/app/api/infra/data/prisma";
import type {
  BillingCustomerRecord,
  ISubscriptionInvoicePdfRepository,
} from "./ISubscriptionInvoicePdfRepository";

const CUSTOMER_SELECT = {
  id: true,
  fullName: true,
  email: true,
  isMaster: true,
  managerId: true,
  cpfCnpj: true,
  phone: true,
  postalCode: true,
  address: true,
  addressNumber: true,
  neighborhood: true,
  complement: true,
  city: true,
  state: true,
} as const;

export class SubscriptionInvoicePdfRepository implements ISubscriptionInvoicePdfRepository {
  async findBillingCustomerBySupabaseId(supabaseId: string): Promise<BillingCustomerRecord | null> {
    const profile = await prisma.profile.findUnique({
      where: { supabaseId },
      select: CUSTOMER_SELECT,
    });

    if (!profile) {
      return null;
    }

    const owner =
      !profile.isMaster && profile.managerId && profile.managerId !== profile.id
        ? await prisma.profile.findUnique({
            where: { id: profile.managerId },
            select: CUSTOMER_SELECT,
          })
        : profile;

    const target = owner ?? profile;

    return {
      name: target.fullName || target.email,
      email: target.email,
      cpfCnpj: target.cpfCnpj,
      phone: target.phone,
      address: {
        street: target.address,
        number: target.addressNumber,
        complement: target.complement,
        neighborhood: target.neighborhood,
        city: target.city,
        state: target.state,
        postalCode: target.postalCode,
      },
    };
  }
}

export const subscriptionInvoicePdfRepository = new SubscriptionInvoicePdfRepository();
