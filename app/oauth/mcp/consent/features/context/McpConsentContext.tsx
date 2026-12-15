"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { McpConsentBootstrapData } from "../services/IMcpConsentService";
import { useMcpConsentController, type McpInitialSessionUser } from "./McpConsentHook";

type McpConsentContextValue = ReturnType<typeof useMcpConsentController>;

const McpConsentContext = createContext<McpConsentContextValue | null>(null);

export function McpConsentProvider({
  children,
  initialSessionUser = null,
  initialBootstrap = null,
}: {
  children: ReactNode;
  initialSessionUser?: McpInitialSessionUser | null;
  initialBootstrap?: McpConsentBootstrapData | null;
}) {
  const value = useMcpConsentController(initialSessionUser, initialBootstrap);
  return <McpConsentContext.Provider value={value}>{children}</McpConsentContext.Provider>;
}

export function useMcpConsentContext(): McpConsentContextValue {
  const ctx = useContext(McpConsentContext);
  if (!ctx) {
    throw new Error("useMcpConsentContext must be used within McpConsentProvider");
  }
  return ctx;
}
