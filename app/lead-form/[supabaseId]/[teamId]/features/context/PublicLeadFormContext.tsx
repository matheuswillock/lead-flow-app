"use client";

import { createContext, useContext, useMemo } from "react";
import { usePublicLeadForm } from "./PublicLeadFormHook";
import type { PublicLeadFormState, PublicLeadFormActions } from "./PublicLeadFormTypes";

type PublicLeadFormContextValue = PublicLeadFormState &
  PublicLeadFormActions & {
    hasWhatsAppStudioAccess: boolean;
  };

const PublicLeadFormContext = createContext<PublicLeadFormContextValue | null>(null);

interface PublicLeadFormProviderProps {
  teamId: string;
  legacySupabaseId?: string;
  hasWhatsAppStudioAccess?: boolean;
  children: React.ReactNode;
}

export function PublicLeadFormProvider({
  teamId,
  legacySupabaseId,
  hasWhatsAppStudioAccess = false,
  children,
}: PublicLeadFormProviderProps) {
  const formValue = usePublicLeadForm(teamId, legacySupabaseId);
  const value = useMemo(
    () => ({ ...formValue, hasWhatsAppStudioAccess }),
    [formValue, hasWhatsAppStudioAccess],
  );

  return (
    <PublicLeadFormContext.Provider value={value}>
      {children}
    </PublicLeadFormContext.Provider>
  );
}

export function usePublicLeadFormContext(): PublicLeadFormContextValue {
  const context = useContext(PublicLeadFormContext);
  if (!context) {
    throw new Error("usePublicLeadFormContext must be used within a PublicLeadFormProvider");
  }
  return context;
}
