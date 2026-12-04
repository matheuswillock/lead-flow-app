"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useComissoesHook, type ComissoesContextValue } from "./ComissoesHook";

const ComissoesContext = createContext<ComissoesContextValue | undefined>(undefined);

export function ComissoesProvider({ children }: { children: ReactNode }) {
  const value = useComissoesHook();
  return <ComissoesContext.Provider value={value}>{children}</ComissoesContext.Provider>;
}

export function useComissoesContext(): ComissoesContextValue {
  const context = useContext(ComissoesContext);
  if (!context) throw new Error("useComissoesContext deve ser usado dentro de ComissoesProvider");
  return context;
}
