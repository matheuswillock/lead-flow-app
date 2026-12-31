import { prisma, withPrismaRetry } from "@/app/api/infra/data/prisma";
import { removeProfileRecord } from "@/app/api/infra/data/repositories/accountDeletion/profileRecordRemoval";
import { normalizePhone } from "@/lib/whatsapp/normalize-phone";
import { phoneContactFields } from "@/lib/phone-contact";
import type { Country } from "react-phone-number-input";
import type { UserRole, Profile, Prisma } from "@prisma/client";
import type { AsaasAccountId } from "@/lib/asaas";
import { createClient } from "@supabase/supabase-js"
import type { IProfileRepository } from "./IProfileRepository";
import { isManagerLikeRole } from "@/lib/roles";
import { GoogleOAuthConnectionRepository } from "../googleOAuthConnection/GoogleOAuthConnectionRepository";

// Função para criar cliente Supabase de forma segura
function createSupabaseClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!url || !serviceKey) {
        if (process.env.NODE_ENV === 'development') {
            console.warn("Supabase URL or Service Key is not defined in environment variables.");
        }
        return null;
    }

    return createClient(url, serviceKey);
}

class PrismaProfileRepository implements IProfileRepository {
    private async ensureDefaultTeamForMaster(
        tx: Prisma.TransactionClient,
        profile: Profile
    ): Promise<{ teamId: string | null }> {
        if (!profile.isMaster) {
            return { teamId: null };
        }

        const existingDefaultTeam = await tx.team.findFirst({
            where: { masterId: profile.id, isDefault: true, deletedAt: null },
            orderBy: { createdAt: "asc" }
        });

        const team =
            existingDefaultTeam ??
            (await tx.team.create({
                data: {
                    name: "Meu Time",
                    masterId: profile.id,
                    isDefault: true
                }
            }));

        await tx.teamMember.upsert({
            where: {
                teamId_profileId: {
                    teamId: team.id,
                    profileId: profile.id
                }
            },
            create: {
                teamId: team.id,
                profileId: profile.id,
                role: "manager",
                functions: profile.functions ?? []
            },
            update: {
                role: "manager",
                functions: profile.functions ?? []
            }
        });

        if (!profile.activeTeamId) {
            await tx.profile.update({
                where: { id: profile.id },
                data: { activeTeamId: team.id }
            });
        }

        return { teamId: team.id };
    }

    async findById(id: string): Promise<Profile | null> {
        try {
            const profile = await prisma.profile.findUnique({ where: { id } });
            return profile ?? null;
        } catch (error) {
            console.error("Error fetching profile by id:", error);
            return null;
        }
    }

    async findBySupabaseId(supabaseId: string): Promise<Profile | null> {
        try {
            const profile = await prisma.profile.findUnique({ where: { supabaseId } });
            return profile ?? null;
        } catch (error) {
            console.error("Error fetching profile:", error);
            return null;
        }
    }

    async findBySupabaseIdWithRelations(supabaseId: string): Promise<Profile | null> {
        try {
            const profile = await withPrismaRetry(async () => {
                const found = await prisma.profile.findUnique({
                    where: { supabaseId },
                    include: {
                        googleConnection: {
                            select: { refreshToken: true, revokedAt: true, googleEmail: true },
                        },
                        manager: {
                            select: {
                                id: true,
                                fullName: true,
                                profileIconUrl: true,
                                email: true,
                                role: true,
                                functions: true
                            }
                        }
                    }
                });

                if (!found) {
                    return null;
                }

                if (found.activeTeamId) {
                    const activeTeamMembership = await prisma.teamMember.findUnique({
                        where: {
                            teamId_profileId: {
                                teamId: found.activeTeamId,
                                profileId: found.id,
                            },
                        },
                        select: {
                            role: true,
                            functions: true,
                            canCreateAccountUsers: true,
                            canManageAccountTeams: true,
                            canTransferAccountLeads: true,
                        },
                    });

                    (found as any).activeTeamMembership = activeTeamMembership;
                }

                const activeTeamMembership = (found as any).activeTeamMembership;

                if (
                    activeTeamMembership &&
                    isManagerLikeRole(activeTeamMembership.role)
                ) {
                    const activeTeamMembers = found.activeTeamId
                        ? await prisma.teamMember.findMany({
                            where: { teamId: found.activeTeamId },
                            select: {
                                role: true,
                                functions: true,
                                profile: {
                                    select: {
                                        id: true,
                                        fullName: true,
                                        profileIconUrl: true,
                                        email: true,
                                        googleConnection: {
                                            select: {
                                                refreshToken: true,
                                                revokedAt: true,
                                                googleEmail: true,
                                            },
                                        },
                                    },
                                },
                            },
                        })
                        : [];

                    // usersAssociated must follow the selected team, not the whole account.
                    (found as any).operators = activeTeamMembers.map(
                        ({ profile, role, functions }) => ({
                            ...profile,
                            role,
                            functions,
                        }),
                    );
                } else {
                    (found as any).operators = [];
                }

                return found;
            }, { label: "ProfileRepository.findBySupabaseIdWithRelations" });

            return profile ?? null;
        } catch (error) {
            console.error("Error fetching profile with relations:", error);
            return null;
        }
    }

    async findFirstTeamIdByProfileId(profileId: string): Promise<string | null> {
        try {
            const teamMember = await prisma.teamMember.findFirst({
                where: { profileId },
                select: { teamId: true },
                orderBy: { createdAt: "asc" },
            });

            return teamMember?.teamId ?? null;
        } catch (error) {
            console.error("Error fetching first teamId by profileId:", error);
            return null;
        }
    }

    async existingByEmailOrPhone(
        email: string,
        phone: string,
        excludeProfileId?: string
    ): Promise<boolean> {
        try {
            const orFilters: Array<{ email?: string; phone?: string }> = [];
            if (email.trim()) {
                orFilters.push({ email: email.trim() });
            }
            if (phone.trim()) {
                orFilters.push({ phone: phone.trim() });
            }
            if (orFilters.length === 0) {
                return false;
            }

            const profile = await prisma.profile.findFirst({
                where: {
                    OR: orFilters,
                    ...(excludeProfileId ? { NOT: { id: excludeProfileId } } : {}),
                },
                select: { id: true },
            });
            return !!profile;
        } catch (error) {
            console.error("Error checking existing profile:", error);
            return false;
        }
    }

    async findByEmail(email: string): Promise<Profile | null> {
        try {
            const profile = await prisma.profile.findUnique({ where: { email } });
            return profile ?? null;
        } catch (error) {
            console.error("Error fetching profile by email:", error);
            return null;
        }
    }

    async findByGoogleEmail(googleEmail: string): Promise<Profile | null> {
        try {
            const profile = await prisma.profile.findFirst({
                where: {
                    googleConnection: {
                        is: { googleEmail },
                    },
                },
            });
            return profile ?? null;
        } catch (error) {
            console.error("Error fetching profile by google email:", error);
            return null;
        }
    }

    async createProfile(
    fullName: string,
    phone: string,
    password: string,
    email: string,
    role: UserRole,
    asaasCustomerId?: string,
    subscriptionId?: string,
    cpfCnpj?: string,
    subscriptionStatus?: string,
    subscriptionPlan?: string,
    operatorCount?: number,
    subscriptionStartDate?: Date,
    trialEndDate?: Date,
    postalCode?: string,
    address?: string,
    addressNumber?: string,
    neighborhood?: string,
    complement?: string,
    city?: string,
    state?: string,
    managerId?: string
  ): Promise<{ profileId: string; supabaseId: string } | null> {
    try {
      
      const supabase = createSupabaseClient();
      if (!supabase) {
        console.error("Failed to initialize Supabase client");
        throw new Error("Erro ao inicializar serviço de autenticação");
      }

      let supabaseUserId: string | null = null;

      try {
        // Criar usuário no Supabase Auth
        const { data: user, error: authError } = await supabase.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          app_metadata: {
            provider: "email"
          }
        });

        if (authError || !user.user) {
          console.error("Erro ao criar usuário no Supabase:", authError);
          
          // Traduzir erro para português
          if (authError?.message.includes('already registered')) {
            throw new Error("Este e-mail já está cadastrado");
          }
          throw new Error("Erro ao criar conta de acesso");
        }

        supabaseUserId = user.user.id;
        const supabaseId = user.user.id;

      // Preparar dados do profile
      const profileData: any = {
        supabaseId,
        fullName,
        phone,
        ...phoneContactFields(phone, "BR"),
        email,
        role,
        // isMaster = true apenas se:
        // 1. É manager/operator E
        // 2. NÃO tem managerId (não foi criado por outro usuário)
        isMaster: !managerId,
      };

      if (
        profileData.isMaster
      ) {
        profileData.functions = ["SDR", "CLOSER"];
      }

      // Se tem managerId, adicionar ao profileData
      if (managerId) {
        profileData.managerId = managerId;
      }

      // Adicionar CPF/CNPJ se fornecido
      if (cpfCnpj) {
        profileData.cpfCnpj = cpfCnpj;
      }

      // Adicionar dados do Asaas se fornecidos
      if (asaasCustomerId) {
        profileData.asaasCustomerId = asaasCustomerId;
      }
      if (subscriptionId) {
        profileData.subscriptionId = subscriptionId;
      }
      if (subscriptionStatus) {
        profileData.subscriptionStatus = subscriptionStatus;
      }
      if (subscriptionPlan) {
        profileData.subscriptionPlan = subscriptionPlan;
      }
      if (operatorCount !== undefined) {
        profileData.operatorCount = operatorCount;
      }
      if (subscriptionStartDate) {
        profileData.subscriptionStartDate = subscriptionStartDate;
      }
      if (trialEndDate) {
        profileData.trialEndDate = trialEndDate;
      }

      // Adicionar endereço se fornecido (undefined check ao invés de truthy)
      console.info('🔍 [ProfileRepository] Valores de endereço ANTES de adicionar:', {
        postalCode, address, addressNumber, neighborhood, complement, city, state
      });
      
      if (postalCode !== undefined) profileData.postalCode = postalCode;
      if (address !== undefined) profileData.address = address;
      if (addressNumber !== undefined) profileData.addressNumber = addressNumber;
      if (neighborhood !== undefined) profileData.neighborhood = neighborhood;
      if (complement !== undefined) profileData.complement = complement;
      if (city !== undefined) profileData.city = city;
      if (state !== undefined) profileData.state = state;

      console.info('📝 [ProfileRepository] profileData APÓS adicionar endereço:', {
        postalCode: profileData.postalCode,
        address: profileData.address,
        addressNumber: profileData.addressNumber,
        neighborhood: profileData.neighborhood,
        complement: profileData.complement,
        city: profileData.city,
        state: profileData.state
      });
      
      console.info('📝 [ProfileRepository] profileData final:', {
        hasSubscriptionId: !!profileData.subscriptionId,
        hasAsaasCustomerId: !!profileData.asaasCustomerId,
        hasSubscriptionPlan: !!profileData.subscriptionPlan,
        hasOperatorCount: profileData.operatorCount !== undefined,
        subscriptionId: profileData.subscriptionId,
        subscriptionPlan: profileData.subscriptionPlan,
        operatorCount: profileData.operatorCount,
        subscriptionStatus: profileData.subscriptionStatus,
        hasSubscriptionStartDate: !!profileData.subscriptionStartDate,
        subscriptionStartDate: profileData.subscriptionStartDate,
        isMaster: profileData.isMaster,
        hasManagerId: !!profileData.managerId,
        role: profileData.role
      });

        const profile = await prisma.$transaction(async (tx) => {
          const createdProfile = await tx.profile.create({
            data: profileData
          });

          await this.ensureDefaultTeamForMaster(tx, createdProfile);

          return createdProfile;
        });

        console.info('✅ [ProfileRepository] Profile criado com sucesso:', {
          profileId: profile.id,
        hasSubscriptionId: !!profile.subscriptionId,
        subscriptionId: profile.subscriptionId,
        subscriptionStatus: profile.subscriptionStatus,
        subscriptionPlan: profile.subscriptionPlan,
        subscriptionStartDate: profile.subscriptionStartDate,
        asaasCustomerId: profile.asaasCustomerId
      });

        return { profileId: profile.id, supabaseId };
        
      } catch (error: any) {
        console.error("❌ [ProfileRepository] Erro ao criar profile:", error);
        
        // ROLLBACK: Limpar dados criados
        if (supabaseUserId) {
          console.warn('🔄 [ProfileRepository] Iniciando rollback...');
          
          try {
            // 1. Deletar profile do banco se foi criado
            const existingProfile = await prisma.profile.findUnique({
              where: { supabaseId: supabaseUserId }
            });
            
            if (existingProfile) {
              await prisma.profile.delete({
                where: { supabaseId: supabaseUserId }
              });
              console.info('✅ [ProfileRepository] Profile deletado do banco');
            }
            
            // 2. Deletar usuário do Supabase Auth
            await supabase.auth.admin.deleteUser(supabaseUserId);
            console.info('✅ [ProfileRepository] Usuário deletado do Supabase Auth');
            
            console.info('✅ [ProfileRepository] Rollback concluído com sucesso');
          } catch (rollbackError) {
            console.error('❌ [ProfileRepository] Erro durante rollback:', rollbackError);
            // Não lançar erro, apenas logar
          }
        }
        
        // Traduzir erros para português
        if (error.message.includes('Unique constraint failed on the fields: (`email`)')) {
          throw new Error("Este e-mail já está cadastrado");
        }
        if (error.message.includes('Unique constraint failed on the fields: (`phone`)')) {
          throw new Error("Este telefone já está cadastrado");
        }
        if (error.message && error.message.includes('já está cadastrado')) {
          throw error; // Já está traduzido
        }
        
        throw new Error("Erro ao criar conta. Tente novamente em alguns instantes.");
      }
    } catch (outerError: any) {
      console.error("❌ [ProfileRepository] Erro geral ao criar profile:", outerError);
      throw outerError;
    }
  }

  async createProfileWithSupabaseId(
    supabaseId: string,
    fullName: string,
    phone: string,
    email: string,
    role: UserRole,
    asaasCustomerId?: string,
    subscriptionId?: string,
    cpfCnpj?: string,
    subscriptionStatus?: string,
    subscriptionPlan?: string,
    operatorCount?: number,
    subscriptionStartDate?: Date,
    trialEndDate?: Date,
    postalCode?: string,
    address?: string,
    addressNumber?: string,
    neighborhood?: string,
    complement?: string,
    city?: string,
    state?: string,
    managerId?: string
  ): Promise<{ profileId: string; supabaseId: string } | null> {
    try {
      if (!supabaseId) {
        throw new Error("Supabase ID é obrigatório");
      }

      const existingProfile = await prisma.profile.findUnique({ where: { supabaseId } });
      if (existingProfile) {
        throw new Error("Perfil já existe para este usuário");
      }

      const profileData: any = {
        supabaseId,
        fullName,
        phone,
        ...phoneContactFields(phone, "BR"),
        email,
        role,
        isMaster: !managerId,
      };

      if (
        profileData.isMaster &&
        (subscriptionId || asaasCustomerId || subscriptionPlan)
      ) {
        profileData.functions = ["SDR", "CLOSER"];
      }

      if (managerId) {
        profileData.managerId = managerId;
      }

      if (cpfCnpj) {
        profileData.cpfCnpj = cpfCnpj;
      }
      if (asaasCustomerId) {
        profileData.asaasCustomerId = asaasCustomerId;
      }
      if (subscriptionId) {
        profileData.subscriptionId = subscriptionId;
      }
      if (subscriptionStatus) {
        profileData.subscriptionStatus = subscriptionStatus;
      }
      if (subscriptionPlan) {
        profileData.subscriptionPlan = subscriptionPlan;
      }
      if (operatorCount !== undefined) {
        profileData.operatorCount = operatorCount;
      }
      if (subscriptionStartDate) {
        profileData.subscriptionStartDate = subscriptionStartDate;
      }
      if (trialEndDate) {
        profileData.trialEndDate = trialEndDate;
      }

      if (postalCode !== undefined) profileData.postalCode = postalCode;
      if (address !== undefined) profileData.address = address;
      if (addressNumber !== undefined) profileData.addressNumber = addressNumber;
      if (neighborhood !== undefined) profileData.neighborhood = neighborhood;
      if (complement !== undefined) profileData.complement = complement;
      if (city !== undefined) profileData.city = city;
      if (state !== undefined) profileData.state = state;

      const profile = await prisma.$transaction(async (tx) => {
        const createdProfile = await tx.profile.create({ data: profileData });

        await this.ensureDefaultTeamForMaster(tx, createdProfile);

        return createdProfile;
      });

      return { profileId: profile.id, supabaseId };
    } catch (error: any) {
      console.error("❌ [ProfileRepository] Erro ao criar profile OAuth:", error);

      if (error.message.includes('Unique constraint failed on the fields: (`email`)')) {
        throw new Error("Este e-mail já está cadastrado");
      }
      if (error.message.includes('Unique constraint failed on the fields: (`phone`)')) {
        throw new Error("Este telefone já está cadastrado");
      }
      if (error.message && error.message.includes('já está cadastrado')) {
        throw error;
      }

      throw new Error("Erro ao criar conta. Tente novamente em alguns instantes.");
    }
  }

    async updateProfile(
        supabaseId: string,
        updates: { 
            fullName?: string; 
            phone?: string; 
            phoneCountry?: string;
            whatsappPhoneVerifiedAt?: Date | null;
            email?: string;
            cpfCnpj?: string;
            postalCode?: string;
            address?: string;
            addressNumber?: string;
            neighborhood?: string;
            complement?: string;
            city?: string;
            state?: string;
            functions?: ("SDR" | "CLOSER")[];
        }
    ): Promise<Profile | null> {
        try {
            // Primeiro, atualizar no Supabase Auth se o email foi alterado
            if (updates.email !== undefined) {
                const supabase = createSupabaseClient();
                if (!supabase) {
                    console.error("Failed to initialize Supabase client");
                    return null;
                }

                const { error: authError } = await supabase.auth.admin.updateUserById(
                    supabaseId,
                    {
                        email: updates.email,
                        email_confirm: true, // Confirma automaticamente o novo email
                    }
                );

                if (authError) {
                    console.error("Error updating email in Supabase Auth:", authError);
                    throw new Error(`Failed to update email in authentication: ${authError.message}`);
                }
                
                console.info("Email updated successfully in Supabase Auth:", updates.email);
            }

            // Depois, atualizar na tabela Profile
            const updateData: any = {};
            
            if (updates.fullName !== undefined) {
                updateData.fullName = updates.fullName;
            }
            
            if (updates.phone !== undefined) {
                updateData.phone = updates.phone;
                Object.assign(
                    updateData,
                    phoneContactFields(updates.phone, (updates.phoneCountry as Country | undefined) ?? "BR")
                );
            } else if (updates.phoneCountry !== undefined) {
                const profile = await prisma.profile.findUnique({
                    where: { supabaseId },
                    select: { phone: true },
                });
                Object.assign(
                    updateData,
                    phoneContactFields(profile?.phone, updates.phoneCountry as Country)
                );
            }

            if (updates.whatsappPhoneVerifiedAt !== undefined) {
                updateData.whatsappPhoneVerifiedAt = updates.whatsappPhoneVerifiedAt;
            }
            
            if (updates.email !== undefined) {
                updateData.email = updates.email;
            }

            if (updates.cpfCnpj !== undefined) {
                updateData.cpfCnpj = updates.cpfCnpj;
            }

            if (updates.postalCode !== undefined) {
                updateData.postalCode = updates.postalCode;
            }

            if (updates.address !== undefined) {
                updateData.address = updates.address;
            }

            if (updates.addressNumber !== undefined) {
                updateData.addressNumber = updates.addressNumber;
            }

            if (updates.neighborhood !== undefined) {
                updateData.neighborhood = updates.neighborhood;
            }

            if (updates.complement !== undefined) {
                updateData.complement = updates.complement;
            }

            if (updates.city !== undefined) {
                updateData.city = updates.city;
            }

            if (updates.state !== undefined) {
                updateData.state = updates.state;
            }

            if (updates.functions !== undefined) {
                updateData.functions = updates.functions;
            }

            const profile = await prisma.profile.update({
                where: { supabaseId },
                data: updateData,
            });
            
            console.info("Profile updated successfully in database:", profile.id);
            return profile;
        } catch (error) {
            console.error("Error updating profile:", error);
            
            // Em caso de erro após atualizar o Auth, tentar reverter (rollback manual)
            if (updates.email !== undefined && error instanceof Error && error.message.includes('authentication')) {
                // Se o erro foi na atualização do banco após sucesso no Auth,
                // tentar reverter o email no Auth (seria ideal buscar o email anterior)
                console.warn("Rollback may be needed for Supabase Auth email update");
            }
            
            return null;
        }
    }

    async updateProfileById(
        profileId: string,
        updates: {
            fullName?: string;
            phone?: string;
            phoneCountry?: string;
            email?: string;
            role?: string;
            functions?: ("SDR" | "CLOSER")[];
        }
    ): Promise<Profile | null> {
        try {
            console.info("🔄 [updateProfileById] Iniciando atualização para profileId:", profileId);
            
            // PASSO 1: Buscar o profile pelo ID para obter o supabaseId
            const existingProfile = await prisma.profile.findUnique({
                where: { id: profileId },
                select: { 
                    supabaseId: true, 
                    email: true,
                    fullName: true,
                    role: true,
                    phone: true,
                }
            });

            if (!existingProfile) {
                console.error("❌ [updateProfileById] Profile não encontrado:", profileId);
                return null;
            }


            // PASSO 2: Verificar se deve atualizar o Supabase Auth
            // Só atualiza se:
            // - O email está sendo alterado
            // - O profile TEM um supabaseId válido
            // - O novo email é diferente do atual
            const shouldUpdateAuth = updates.email !== undefined && 
                                    existingProfile.supabaseId !== null && 
                                    updates.email !== existingProfile.email;

            if (shouldUpdateAuth) {
                console.info("🔐 [updateProfileById] Atualizando Supabase Auth...");
                
                try {
                    const supabase = createSupabaseClient();
                    if (!supabase) {
                        console.error("❌ [updateProfileById] Falha ao inicializar Supabase client");
                        console.warn("⚠️ [updateProfileById] Continuando apenas com atualização do banco");
                    } else {
                        const { error: authError } = await supabase.auth.admin.updateUserById(
                            existingProfile.supabaseId!,
                            {
                                email: updates.email,
                                email_confirm: true,
                            }
                        );

                        if (authError) {
                            console.error("❌ [updateProfileById] Erro ao atualizar Supabase Auth:", authError.message);
                            console.warn("⚠️ [updateProfileById] Continuando apenas com atualização do banco");
                        } else {
                            console.info("✅ [updateProfileById] Email atualizado no Supabase Auth");
                        }
                    }
                } catch (authUpdateError) {
                    console.error("❌ [updateProfileById] Exceção ao atualizar Supabase Auth:", authUpdateError);
                    console.warn("⚠️ [updateProfileById] Continuando apenas com atualização do banco");
                }
            } else if (updates.email !== undefined && !existingProfile.supabaseId) {
                console.info("ℹ️ [updateProfileById] Pulando atualização do Auth - usuário sem supabaseId (criado via checkout)");
            } else if (updates.email === existingProfile.email) {
                console.info("ℹ️ [updateProfileById] Email não foi alterado, pulando atualização do Auth");
            }

            // PASSO 3: Atualizar na tabela Profile (banco de dados)
            console.info("💾 [updateProfileById] Atualizando banco de dados...");
            
            const updateData: any = {};
            
            if (updates.fullName !== undefined) {
                updateData.fullName = updates.fullName;
                console.info("📝 [updateProfileById] Atualizando fullName:", updates.fullName);
            }
            
            if (updates.phone !== undefined) {
                updateData.phone = updates.phone;
                Object.assign(
                    updateData,
                    phoneContactFields(updates.phone, (updates.phoneCountry as Country | undefined) ?? "BR")
                );
                if (normalizePhone(existingProfile.phone ?? "") !== normalizePhone(updates.phone)) {
                    updateData.whatsappPhoneVerifiedAt = null;
                }
                console.info("📞 [updateProfileById] Atualizando phone:", updates.phone);
            } else if (updates.phoneCountry !== undefined) {
                Object.assign(
                    updateData,
                    phoneContactFields(existingProfile.phone, updates.phoneCountry as Country)
                );
            }
            
            if (updates.email !== undefined) {
                updateData.email = updates.email;
                console.info("📧 [updateProfileById] Atualizando email:", updates.email);
            }

            if (updates.role !== undefined) {
                updateData.role = updates.role;
                console.info("👤 [updateProfileById] Atualizando role:", `${existingProfile.role} → ${updates.role}`);
            }

            if (updates.functions !== undefined) {
                updateData.functions = updates.functions;
                console.info("🧩 [updateProfileById] Atualizando functions:", updates.functions);
            }

            const profile = await prisma.profile.update({
                where: { id: profileId },
                data: updateData,
            });
            
            return profile;
        } catch (error) {
            console.error("❌ [updateProfileById] Erro ao atualizar profile:", error);
            return null;
        }
    }

    async updatePassword(supabaseId: string, newPassword: string): Promise<boolean> {
        try {
            const supabase = createSupabaseClient();
            if (!supabase) {
                console.error("Failed to initialize Supabase client");
                return false;
            }

            // Atualizar senha apenas no Supabase Auth
            const { error: authError } = await supabase.auth.admin.updateUserById(
                supabaseId,
                {
                    password: newPassword
                }
            );

            if (authError) {
                console.error("Error updating password in Supabase Auth:", authError);
                return false;
            }

            console.info("Password updated successfully in Supabase Auth for user:", supabaseId);
            return true;
        } catch (error) {
            console.error("Error updating password:", error);
            return false;
        }
    }

    async updateProfileIcon(supabaseId: string, profileIconId: string | null, profileIconUrl: string | null): Promise<Profile | null> {
        try {
            const profile = await prisma.profile.update({
                where: { supabaseId },
                data: { 
                    profileIconId,
                    profileIconUrl 
                },
            });
            
            console.info("Profile icon updated successfully:", profile.id);
            return profile;
        } catch (error) {
            console.error("Error updating profile icon:", error);
            return null;
        }
    }

    async updateGoogleCalendarAuth(
        supabaseId: string,
        updates: {
            accessToken?: string | null;
            refreshToken?: string | null;
            expiresAt?: Date | null;
            email?: string | null;
            connected?: boolean;
        }
    ): Promise<Profile | null> {
        try {
            const connectionRepo = new GoogleOAuthConnectionRepository()
            const currentProfile = await prisma.profile.findUnique({
                where: { supabaseId },
            })
            if (!currentProfile) {
                return null
            }

            const profile = await prisma.profile.update({
                where: { id: currentProfile.id },
                data: {
                    googleConnectionId:
                        updates.connected === false ? null : undefined,
                },
            })

            const currentConnection = profile.googleConnectionId
                ? await connectionRepo.findById(profile.googleConnectionId)
                : null
            const wantsConnect = updates.connected ?? true
            const googleEmail =
                updates.email == null
                    ? currentConnection?.googleEmail ?? null
                    : updates.email

            if (wantsConnect && !googleEmail) {
                console.error(
                    "[ProfileRepository] updateGoogleCalendarAuth: missing googleEmail; cannot upsert google_oauth_connection",
                    { profileId: profile.id, supabaseId }
                )
                return null
            }

            if (googleEmail && wantsConnect) {
                let connection = await connectionRepo.findByGoogleEmail(googleEmail)

                if (!connection) {
                    connection = await connectionRepo.create({
                        googleEmail,
                        accessToken: updates.accessToken ?? null,
                        refreshToken: updates.refreshToken ?? null,
                        tokenExpiresAt: updates.expiresAt ?? null,
                        ownerProfileId: profile.id,
                    })
                } else {
                    await connectionRepo.updateTokens(connection.id, {
                        accessToken: updates.accessToken ?? connection.accessToken,
                        refreshToken: updates.refreshToken ?? connection.refreshToken,
                        tokenExpiresAt: updates.expiresAt ?? connection.tokenExpiresAt,
                        lastRefreshedAt: new Date(),
                        lastRefreshError: null,
                    })
                    await connectionRepo.attachToProfile(connection.id, profile.id)
                }

                await prisma.profile.update({
                    where: { id: profile.id },
                    data: { googleConnectionId: connection.id },
                })
            }

            if (updates.connected === false) {
                await connectionRepo.detachFromProfile(profile.id)
            }

            const updatedProfile = await prisma.profile.findUnique({
                where: { id: profile.id },
            })

            console.info("Google Calendar auth updated:", profile.id);
            return updatedProfile;
        } catch (error) {
            console.error("Error updating Google Calendar auth:", error);
            return null;
        }
    }

    /** Rollback de cadastro: apaga de fato só perfil sem leads; com leads, vira exclusão lógica. */
    async deleteProfile(supabaseId: string): Promise<Profile | null> {
        try {
            const found = await prisma.profile.findUnique({ where: { supabaseId }, select: { id: true } });
            if (!found) return null;
            return await removeProfileRecord(found.id);
        } catch (error) {
            console.error("Error deleting profile:", error);
            return null;
        }
    }

    async createBackofficeProfile(
        supabaseId: string,
        email: string,
        fullName: string
    ): Promise<{ profileId: string }> {
        const profile = await prisma.profile.create({
            data: {
                supabaseId,
                email,
                fullName,
                role: "backoffice",
                isMaster: false,
            },
        })
        console.info("[ProfileRepository] BackofficeProfile criado:", profile.id)
        return { profileId: profile.id }
    }

    async findAsaasSyncProfileById(profileId: string) {
        return prisma.profile.findUnique({
            where: { id: profileId },
            select: {
                id: true,
                fullName: true,
                email: true,
                cpfCnpj: true,
                phone: true,
                postalCode: true,
                address: true,
                addressNumber: true,
                neighborhood: true,
                complement: true,
                asaasCustomerId: true,
                asaasCustomerAccount: true,
            },
        });
    }

    async updateAsaasCustomerId(profileId: string, asaasCustomerId: string): Promise<void> {
        // E5 de [[10 — Fundações Multi-conta — Backend]] (DA1/M4.7): todo
        // customer novo nasce na conta primary — os únicos chamadores deste
        // método gravam um customerId recém-criado via AsaasCustomerGateway.
        await prisma.profile.update({
            where: { id: profileId },
            data: { asaasCustomerId, asaasCustomerAccount: "primary" },
        });
    }

  async findContactById(id: string) {
    return await prisma.profile.findUnique({
      where: { id },
      select: { id: true, email: true, fullName: true },
    });
  }

  async findIdentityById(id: string) {
    return await prisma.profile.findUnique({
      where: { id },
      select: { id: true, supabaseId: true },
    });
  }

  async findTimezoneBySupabaseId(supabaseId: string) {
    return await prisma.profile.findUnique({
      where: { supabaseId },
      select: { id: true, timezone: true },
    });
  }

  async findAuthContactBySupabaseId(supabaseId: string) {
    return await prisma.profile.findUnique({
      where: { supabaseId },
      select: { id: true, email: true },
    });
  }

  async updateTimezoneBySupabaseId(supabaseId: string, timezone: string) {
    return await prisma.profile.update({
      where: { supabaseId },
      data: { timezone },
      select: { id: true },
    });
  }

  async findFirstActiveMasterManager() {
    return await prisma.profile.findFirst({
      where: {
        role: "manager",
        isMaster: true,
        subscriptionStatus: { in: ["active", "trial"] },
      },
      select: { id: true, supabaseId: true },
    });
  }

  async findWithGoogleConnectionById(id: string) {
    return await prisma.profile.findUnique({
      where: { id },
      include: {
        googleConnection: {
          select: {
            accessToken: true,
            refreshToken: true,
            tokenExpiresAt: true,
            revokedAt: true,
          },
        },
      },
    });
  }

  // ---------------------------------------------------------------------
  // CheckoutAsaasUseCase (E5 de [[10 — Fundações Multi-conta — Backend]])
  // ---------------------------------------------------------------------

  async markProfileCheckoutTrialStarted(profileId: string): Promise<void> {
    await prisma.profile.update({
      where: { id: profileId },
      data: { subscriptionStatus: "trial", subscriptionPlan: "manager_base" },
    });
  }

  async clearAsaasCustomerId(supabaseId: string): Promise<void> {
    await prisma.profile.update({
      where: { supabaseId },
      data: { asaasCustomerId: null },
    });
  }

  async createOperatorProfileFromPendingOperator(input: {
    supabaseId: string;
    fullName: string;
    email: string;
    phone?: string | null;
    role: UserRole;
    functions: ("SDR" | "CLOSER")[];
    managerId: string;
  }): Promise<Profile> {
    return prisma.profile.create({
      data: {
        supabaseId: input.supabaseId,
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        ...phoneContactFields(input.phone, "BR"),
        role: input.role,
        functions: input.functions,
        managerId: input.managerId,
        subscriptionStatus: "active",
        subscriptionPlan: null,
      },
    });
  }

  async findByAsaasSubscriptionIdAndAccount(
    subscriptionId: string,
    account: AsaasAccountId
  ): Promise<Profile | null> {
    return prisma.profile.findFirst({
      where: { asaasSubscriptionId: subscriptionId, asaasSubscriptionAccount: account },
    });
  }

  async findByAsaasCustomerIdAndAccount(
    customerId: string,
    account: AsaasAccountId
  ): Promise<Profile | null> {
    return prisma.profile.findFirst({
      where: { asaasCustomerId: customerId, asaasCustomerAccount: account },
    });
  }

  async updateSubscriptionAfterCheckout(input: {
    profileId: string;
    subscriptionId: string;
    account: AsaasAccountId;
    cycle: string;
    startDate: Date;
    nextDueDate: Date;
  }): Promise<void> {
    await prisma.$transaction(async (transaction) => {
      await transaction.profile.update({
        where: { id: input.profileId },
        data: {
          asaasSubscriptionId: input.subscriptionId,
          asaasSubscriptionAccount: input.account,
          subscriptionStatus: "active",
          subscriptionCycle: input.cycle,
          subscriptionStartDate: input.startDate,
          subscriptionNextDueDate: input.nextDueDate,
        },
      });
      await transaction.profileSubscription.upsert({
        where: { profileId: input.profileId },
        create: {
          profileId: input.profileId,
          asaasSubscriptionId: input.subscriptionId,
          asaasSubscriptionAccount: input.account,
          subscriptionStatus: "active",
          subscriptionCycle: input.cycle,
          subscriptionStartDate: input.startDate,
          subscriptionNextDueDate: input.nextDueDate,
        },
        update: {
          asaasSubscriptionId: input.subscriptionId,
          asaasSubscriptionAccount: input.account,
          subscriptionStatus: "active",
          subscriptionCycle: input.cycle,
          subscriptionStartDate: input.startDate,
          subscriptionNextDueDate: input.nextDueDate,
        },
      });
    });
  }

  async activateSubscription(profileId: string): Promise<void> {
    await prisma.profile.update({
      where: { id: profileId },
      data: { subscriptionStatus: "active", subscriptionStartDate: new Date() },
    });
  }

  async updateActiveTeamId(profileId: string, teamId: string): Promise<void> {
    await prisma.profile.update({
      where: { id: profileId },
      data: { activeTeamId: teamId },
    });
  }
}

export const profileRepository: IProfileRepository = new PrismaProfileRepository();
export type { IProfileRepository };
