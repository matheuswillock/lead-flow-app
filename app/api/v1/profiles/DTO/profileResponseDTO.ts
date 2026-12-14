import type { UserRole, UserFunction } from "@prisma/client";
import { Output } from "@/lib/output";
import { isManagerLikeRole } from "@/lib/roles";
import { isGoogleConnectionActive } from "@/lib/google/connection";

export interface UserAssociated {
  id: string; 
  name: string; 
  avatarImageUrl: string;
  email: string;
  role: UserRole;
  functions?: UserFunction[];
  googleCalendarConnected?: boolean;
}

export interface ProfileResponseDTO {
  id: string;
  email: string;
  supabaseId: string | null;
  phone: string | null;
  phoneCountry: string | null;
  phoneE164: string | null;
  whatsappPhoneVerifiedAt: string | null;
  fullName: string | null;
  cpfCnpj: string | null;
  postalCode: string | null;
  address: string | null;
  addressNumber: string | null;
  neighborhood: string | null;
  complement: string | null;
  city: string | null;
  state: string | null;
  role: UserRole;
  functions: UserFunction[];
  isMaster: boolean;
  canCreateAccountUsers: boolean;
  canManageAccountTeams: boolean;
  canTransferAccountLeads?: boolean;
  hasPermanentSubscription: boolean;
  managerId: string | null;
  profileIconId: string | null;
  profileIconUrl: string | null;
  googleCalendarConnected: boolean;
  googleEmail: string | null;
  subscriptionId: string | null;
  subscriptionStatus: string | null;
  activeTeamId: string | null;
  createdAt: string;
  updatedAt: string;
  usersAssociated: UserAssociated[];
}

export function createProfileResponseDTO(profile: any): ProfileResponseDTO {
  const usersAssociated: UserAssociated[] = [];
  const activeMembership = profile.activeTeamMembership ?? null;
  const effectiveRole = activeMembership?.role ?? profile.role;
  const effectiveFunctions = activeMembership?.functions ?? profile.functions ?? [];
  
  // SEMPRE incluir o próprio usuário no array como primeiro item
  const currentUser: UserAssociated = {
    id: profile.id,
    name: profile.fullName || 'N/A',
    avatarImageUrl: profile.profileIconUrl || '',
    email: profile.email,
    role: effectiveRole,
    functions: effectiveFunctions,
    googleCalendarConnected: profile.googleCalendarConnected ?? false,
  };
  
  usersAssociated.push(currentUser);
  
  // Se for manager, incluir TAMBÉM todos os operadores (evitando duplicatas)
  if (isManagerLikeRole(effectiveRole) && profile.operators && profile.operators.length > 0) {
    const operators = profile.operators
      .filter((operator: any) => operator.id !== profile.id) // Evitar duplicar o próprio usuário
      .map((operator: any) => ({
        id: operator.id,
        name: operator.fullName || 'N/A',
        avatarImageUrl: operator.profileIconUrl || '',
        email: operator.email,
        role: operator.role,
        functions: operator.functions ?? [],
        googleCalendarConnected: isGoogleConnectionActive(operator.googleConnection),
      }));
    
    usersAssociated.push(...operators);
  }
  
  // Garantir que sempre há pelo menos 1 usuário (o próprio)
  if (usersAssociated.length === 0) {
    usersAssociated.push(currentUser);
  }
  
  return {
    id: profile.id,
    email: profile.email,
    supabaseId: profile.supabaseId,
    phone: profile.phone,
    phoneCountry: profile.phoneCountry ?? null,
    phoneE164: profile.phoneE164 ?? null,
    whatsappPhoneVerifiedAt: profile.whatsappPhoneVerifiedAt
      ? (profile.whatsappPhoneVerifiedAt instanceof Date
          ? profile.whatsappPhoneVerifiedAt.toISOString()
          : profile.whatsappPhoneVerifiedAt)
      : null,
    fullName: profile.fullName,
    cpfCnpj: profile.cpfCnpj ?? null,
    postalCode: profile.postalCode ?? null,
    address: profile.address ?? null,
    addressNumber: profile.addressNumber ?? null,
    neighborhood: profile.neighborhood ?? null,
    complement: profile.complement ?? null,
    city: profile.city ?? null,
    state: profile.state ?? null,
    role: effectiveRole,
    functions: effectiveFunctions,
    isMaster: profile.isMaster ?? false,
    canCreateAccountUsers:
      effectiveRole === "manager" && activeMembership?.canCreateAccountUsers === true,
    canManageAccountTeams:
      effectiveRole === "manager" && activeMembership?.canManageAccountTeams === true,
    canTransferAccountLeads:
      (effectiveRole === "manager" || effectiveRole === "backoffice") &&
      activeMembership?.canTransferAccountLeads === true,
    hasPermanentSubscription: profile.hasPermanentSubscription ?? false,
    managerId: profile.managerId,
    profileIconId: profile.profileIconId,
    profileIconUrl: profile.profileIconUrl,
    googleCalendarConnected: isGoogleConnectionActive(profile.googleConnection),
    googleEmail: profile.googleConnection?.googleEmail ?? null,
    subscriptionId: profile.subscriptionId ?? null,
    subscriptionStatus: profile.subscriptionStatus ?? null,
    activeTeamId: profile.activeTeamId ?? null,
    createdAt: (profile.createdAt instanceof Date ? profile.createdAt.toISOString() : profile.createdAt) as string,
    updatedAt: (profile.updatedAt instanceof Date ? profile.updatedAt.toISOString() : profile.updatedAt) as string,
    usersAssociated,
  };
}

/**
 * Creates an Output object from a profile
 * @param profile - The profile object (can be null)
 * @param successMessage - Message to use when profile is found
 * @param notFoundMessage - Message to use when profile is null
 * @returns Output object with appropriate success/error state
 */
export function createProfileOutput(
  profile: any | null
): Output {
  const successMessage = "Profile retrieved successfully";
  const notFoundMessage = "Profile not found";

  if (!profile) {
    return new Output(false, [], [notFoundMessage], null);
  }

  return new Output(true, [successMessage], [], createProfileResponseDTO(profile));
}

