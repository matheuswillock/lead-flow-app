"use client"

import { createContext, useContext, type ReactNode } from "react"
import { useDeletedLeadsHook } from "./DeletedLeadsHook"

type DeletedLeadsContextValue = ReturnType<typeof useDeletedLeadsHook>

const DeletedLeadsContext = createContext<DeletedLeadsContextValue | undefined>(undefined)

export function DeletedLeadsProvider({ children }: { children: ReactNode }) {
  const value = useDeletedLeadsHook()
  return <DeletedLeadsContext.Provider value={value}>{children}</DeletedLeadsContext.Provider>
}

export function useDeletedLeadsContext(): DeletedLeadsContextValue {
  const ctx = useContext(DeletedLeadsContext)
  if (!ctx) {
    throw new Error("useDeletedLeadsContext deve ser usado dentro de DeletedLeadsProvider")
  }
  return ctx
}
