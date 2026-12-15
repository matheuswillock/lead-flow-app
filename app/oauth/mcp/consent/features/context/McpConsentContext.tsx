"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useMcpConsentController, type McpInitialSessionUser } from "./McpConsentHook";

type McpConsentContextValue = ReturnType<typeof useMcpConsentController>;

const McpConsentContext = createContext<McpConsentContextValue | null>(null);

export function McpConsentProvider({
  children,
  initialSessionUser = null,
}: {
  children: ReactNode;
  initialSessionUser?: McpInitialSessionUser | null;
}) {
  const value = useMcpConsentController(initialSessionUser);
  return <McpConsentContext.Provider value={value}>{children}</McpConsentContext.Provider>;
}

export function useMcpConsentContext(): McpConsentContextValue {
  const ctx = useContext(McpConsentContext);
  if (!ctx) {
    throw new Error("useMcpConsentContext must be used within McpConsentProvider");
  }
  return ctx;
}
